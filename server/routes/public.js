// 公开分享路由：/f/:token 落地页（文件 / 文件夹）、解锁、下载、内联预览
import { Router } from "express";
import archiver from "archiver";
import { db, getSetting } from "../db.js";
import { isShareUnlocked, markShareUnlocked, unlockLimiter } from "../auth.js";
import { verifyPassword, nowIso, clientIp, wrap } from "../utils.js";
import { baseUrlOf } from "../serialize.js";
import { streamFile, openStorageStream } from "../storage.js";
import { shareStatusPage, sharePasswordPage, sharePage, shareFolderPage } from "../pages.js";
import { mimeFor } from "../media.js";

const router = Router();

async function findShare(token) {
  if (!/^[a-z0-9]{6,32}$/.test(String(token))) return null;
  return await db.prepare(`
    SELECT s.*,
           f.name AS file_name, f.mime AS file_mime, f.size AS file_size, f.created_at AS file_created_at,
           f.storage_key AS storage_key, f.deleted_at AS file_deleted_at, f.owner_id AS file_owner_id,
           fo.name AS folder_name, fo.deleted_at AS folder_deleted_at, fo.owner_id AS folder_owner_id,
           u.display_name AS owner_display_name, u.username AS owner_username
    FROM shares s
    LEFT JOIN files f ON f.id = s.file_id
    LEFT JOIN folders fo ON fo.id = s.folder_id
    LEFT JOIN users u ON u.id = COALESCE(f.owner_id, fo.owner_id)
    WHERE s.id = ?
  `).get(String(token));
}

function siteName() {
  return getSetting("site_name", "OmniShare");
}

/** 检查分享链接状态；正常返回 null，否则返回给访问者看的状态页描述 */
function shareProblem(share) {
  if (share.folder_id) {
    if (!share.folder_name || share.folder_deleted_at) {
      return { status: 404, icon: "ghost", title: "文件夹不存在或已被删除", message: "分享者可能已经删除了这个文件夹，请向对方确认。" };
    }
  } else if (!share.file_name || share.file_deleted_at) {
    return { status: 404, icon: "ghost", title: "文件不存在或已被删除", message: "分享者可能已经删除了这个文件，请向对方确认。" };
  }
  if (share.disabled) {
    return { status: 410, icon: "ban", title: "链接已被停用", message: "分享者已经停用了这条分享链接。" };
  }
  if (share.expires_at && share.expires_at <= nowIso()) {
    const d = new Date(share.expires_at).toLocaleString("zh-CN", { hour12: false });
    return { status: 410, icon: "clock", title: "链接已过期", message: `这条分享链接已于 ${d} 过期失效。` };
  }
  if (share.max_downloads !== null && share.max_downloads !== undefined && Number(share.download_count) >= Number(share.max_downloads)) {
    return { status: 410, icon: "download", title: "下载次数已用完", message: `这条链接最多允许下载 ${share.max_downloads} 次，已达上限。` };
  }
  return null;
}

async function sendProblem(res, problem) {
  res.status(problem.status).type("html").send(shareStatusPage({ siteName: await siteName(), ...problem }));
}

function needsPassword(req, share) {
  return !!share.password_hash && !isShareUnlocked(req, share);
}

function passwordPageOpts(share) {
  if (share.folder_id) {
    return { fileName: share.folder_name || "文件夹", fileSize: 0, metaText: "文件夹 · 此分享受密码保护", tipText: "验证通过后即可查看和下载文件夹内容" };
  }
  return { fileName: share.file_name, fileSize: share.file_size };
}

async function recordShareDownload(req, share, fileId) {
  if (req.method === "HEAD") return;
  const now = nowIso();
  await db.prepare("UPDATE shares SET download_count = download_count + 1, last_access_at = ? WHERE id = ?").run(now, share.id);
  if (fileId) await db.prepare("UPDATE files SET download_count = download_count + 1 WHERE id = ?").run(fileId);
  await db.prepare("INSERT INTO download_logs (file_id, share_id, kind, ip, user_agent, created_at) VALUES (?, ?, 'download', ?, ?, ?)")
    .run(fileId || "", share.id, clientIp(req), String(req.headers["user-agent"] || "").slice(0, 300), now);
}

async function doDownload(req, res, share) {
  await recordShareDownload(req, share, share.file_id);
  await streamFile(req, res, {
    key: share.storage_key,
    size: share.file_size,
    mime: share.file_mime || mimeFor(share.file_name),
    filename: share.file_name,
    inline: false,
  });
}

// ---------- 文件夹分享：内容按文件夹当前状态实时生成 ----------

async function ownerFolderMap(ownerId) {
  const rows = await db.prepare("SELECT id, name, parent_id FROM folders WHERE owner_id = ? AND deleted_at IS NULL").all(ownerId);
  return new Map(rows.map((r) => [r.id, r]));
}

/** 从 rootId 到 folderId 的路径（含两端）；不在 rootId 子树内返回 null */
function pathInSubtree(map, rootId, folderId) {
  const out = [];
  let cur = folderId, guard = 0;
  while (cur && guard++ < 500) {
    const row = map.get(cur);
    if (!row) return null;
    out.unshift(row);
    if (cur === rootId) return out;
    cur = row.parent_id || null;
  }
  return null;
}

async function renderFolderPage(req, res, share) {
  const folderParam = String(req.query.folder || "").trim();
  const map = await ownerFolderMap(share.folder_owner_id);
  const path = pathInSubtree(map, share.folder_id, folderParam || share.folder_id);
  if (!path) {
    return await sendProblem(res, { status: 404, icon: "ghost", title: "文件夹不存在", message: "这个子文件夹不存在或已被删除。" });
  }
  const current = path[path.length - 1];
  const folders = await db.prepare(`
    SELECT fo.*, (SELECT COUNT(*) FROM files cf WHERE cf.folder_id = fo.id AND cf.deleted_at IS NULL) AS file_count
    FROM folders fo
    WHERE fo.owner_id = ? AND fo.deleted_at IS NULL AND fo.parent_id = ?
    ORDER BY LOWER(fo.name) ASC
  `).all(share.folder_owner_id, current.id);
  const files = await db.prepare("SELECT * FROM files WHERE owner_id = ? AND deleted_at IS NULL AND folder_id = ? ORDER BY LOWER(name) ASC")
    .all(share.folder_owner_id, current.id);
  await db.prepare("UPDATE shares SET view_count = view_count + 1, last_access_at = ? WHERE id = ?").run(nowIso(), share.id);
  res.type("html").send(shareFolderPage({
    siteName: await siteName(),
    share,
    folder: { id: current.id, name: current.name },
    path: path.map((p) => ({ id: p.id, name: p.name })),
    folders,
    files,
    ownerName: share.owner_display_name || share.owner_username || "匿名用户",
  }));
}

/** 解析多选下载参数：ids=f:<文件id>,d:<文件夹id>... */
function parseSelection(raw) {
  if (!raw) return null;
  const parts = String(raw).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 500);
  const files = new Set(), folders = new Set();
  for (const p of parts) {
    const m = /^([fd]):([a-z0-9]{4,40})$/.exec(p);
    if (!m) continue;
    if (m[1] === "f") files.add(m[2]); else folders.add(m[2]);
  }
  return { files, folders };
}

/** 分享文件夹子树内的文件（相对路径 + 存储键），随文件夹增减实时变化；selection 为空表示整个文件夹 */
async function sharedFolderEntries(ownerId, rootId, selection = null) {
  const folders = await db.prepare("SELECT id, name, parent_id FROM folders WHERE owner_id = ? AND deleted_at IS NULL").all(ownerId);
  const byId = new Map(folders.map((f) => [f.id, f]));
  if (!byId.has(rootId)) return [];
  const relDir = (folderId) => {
    const parts = [];
    let cur = folderId, guard = 0;
    while (cur && cur !== rootId && guard++ < 500) {
      const row = byId.get(cur);
      if (!row) return null;
      parts.unshift(row.name);
      cur = row.parent_id || null;
    }
    return cur === rootId ? parts : null;
  };
  let inChosenFolder = null;
  if (selection) {
    const chosenFolders = new Set();
    for (const fid of selection.folders) {
      if (byId.has(fid) && relDir(fid)) chosenFolders.add(fid);
    }
    inChosenFolder = (folderId) => {
      let cur = folderId, guard = 0;
      while (cur && guard++ < 500) {
        if (chosenFolders.has(cur)) return true;
        if (cur === rootId) return false;
        const row = byId.get(cur);
        if (!row) return false;
        cur = row.parent_id || null;
      }
      return false;
    };
  }
  const rows = await db.prepare("SELECT id, name, size, storage_key, folder_id FROM files WHERE owner_id = ? AND deleted_at IS NULL AND folder_id IS NOT NULL ORDER BY LOWER(name) ASC")
    .all(ownerId);
  const out = [];
  for (const r of rows) {
    const dir = relDir(r.folder_id);
    if (!dir) continue;
    if (selection && !selection.files.has(r.id) && !inChosenFolder(r.folder_id)) continue;
    out.push({ key: r.storage_key, name: [...dir, r.name].join("/") });
  }
  const used = new Map();
  for (const e of out) {
    const n = used.get(e.name) || 0;
    used.set(e.name, n + 1);
    if (n > 0) {
      const slash = e.name.lastIndexOf("/");
      const dir = slash >= 0 ? e.name.slice(0, slash + 1) : "";
      const base = e.name.slice(slash + 1);
      const dot = base.lastIndexOf(".");
      e.name = dot > 0 ? `${dir}${base.slice(0, dot)} (${n + 1})${base.slice(dot)}` : `${dir}${base} (${n + 1})`;
    }
  }
  return out;
}

function contentDisposition(type, filename) {
  const ascii = String(filename).replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

async function doFolderZip(req, res, share, selection = null) {
  const entries = await sharedFolderEntries(share.folder_owner_id, share.folder_id, selection);
  if (!entries.length) {
    return res.status(selection ? 400 : 200).type("html").send(shareStatusPage({
      siteName: await siteName(),
      icon: "folder",
      title: selection ? "没有可下载的文件" : "文件夹里还没有文件",
      message: selection ? "所选文件可能已被移除，请刷新页面后重试。" : "分享者还没有往这个文件夹里放文件，稍后再来看看。",
    }));
  }
  await recordShareDownload(req, share, null);
  let zipBase = share.folder_name || "文件夹";
  if (selection) {
    if (selection.folders.size === 1 && selection.files.size === 0) {
      const fid = Array.from(selection.folders)[0];
      const fo = await db.prepare("SELECT name FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(fid, share.folder_owner_id);
      if (fo) zipBase = fo.name;
    } else {
      zipBase = `${share.folder_name || "文件夹"}-已选`;
    }
  }
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", contentDisposition("attachment", `${zipBase}.zip`));
  res.setHeader("X-Content-Type-Options", "nosniff");
  const archive = archiver("zip", { store: true });
  archive.on("warning", (err) => console.error("[zip] warning:", err.message));
  archive.on("error", (err) => { console.error("[zip] error:", err.message); res.destroy(err); });
  res.on("close", () => archive.destroy());
  archive.pipe(res);
  for (const e of entries) {
    try {
      archive.append(await openStorageStream(e.key), { name: e.name });
    } catch (err) {
      console.error("[zip] 跳过不存在文件:", e.name, err.message);
    }
  }
  archive.finalize();
}

async function doFolderFileDownload(req, res, share, fileId) {
  const map = await ownerFolderMap(share.folder_owner_id);
  if (!map.has(share.folder_id)) {
    return await sendProblem(res, { status: 404, icon: "ghost", title: "文件夹不存在或已被删除", message: "分享者可能已经删除了这个文件夹，请向对方确认。" });
  }
  const file = await db.prepare("SELECT * FROM files WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(String(fileId), share.folder_owner_id);
  if (!file || !file.folder_id || !pathInSubtree(map, share.folder_id, file.folder_id)) {
    return await sendProblem(res, { status: 404, icon: "ghost", title: "文件不存在", message: "这个文件不在分享的文件夹里，或已被删除。" });
  }
  await recordShareDownload(req, share, file.id);
  await streamFile(req, res, {
    key: file.storage_key,
    size: file.size,
    mime: file.mime || mimeFor(file.name),
    filename: file.name,
    inline: false,
  });
}

// ---------- 公开路由 ----------

// 分享落地页（文件页 / 文件夹页；?dl=1 直接下载 / 打包下载）
router.get("/f/:token", wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  const share = await findShare(req.params.token);
  if (!share) {
    return await sendProblem(res, { status: 404, icon: "ghost", title: "分享链接不存在", message: "链接可能输入有误，或分享已被撤销。" });
  }
  const problem = shareProblem(share);
  if (problem) return await sendProblem(res, problem);

  const wantsDownload = req.query.dl === "1";
  const next = wantsDownload ? "dl" : "";

  if (needsPassword(req, share)) {
    return res.status(401).type("html").send(sharePasswordPage({
      siteName: await siteName(), share, ...passwordPageOpts(share), next,
    }));
  }
  if (share.folder_id) {
    if (wantsDownload) return await doFolderZip(req, res, share);
    return await renderFolderPage(req, res, share);
  }
  if (wantsDownload) return await doDownload(req, res, share);

  await db.prepare("UPDATE shares SET view_count = view_count + 1, last_access_at = ? WHERE id = ?").run(nowIso(), share.id);
  await db.prepare("INSERT INTO download_logs (file_id, share_id, kind, ip, user_agent, created_at) VALUES (?, ?, 'view', ?, ?, ?)")
    .run(share.file_id, share.id, clientIp(req), String(req.headers["user-agent"] || "").slice(0, 300), nowIso());

  res.type("html").send(sharePage({
    siteName: await siteName(),
    share,
    file: { name: share.file_name, mime: share.file_mime, size: share.file_size, created_at: share.file_created_at },
    ownerName: share.owner_display_name || share.owner_username || "匿名用户",
    baseUrl: baseUrlOf(req),
  }));
}));

// 密码验证
router.post("/f/:token/unlock", wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  const share = await findShare(req.params.token);
  if (!share) {
    return await sendProblem(res, { status: 404, icon: "ghost", title: "分享链接不存在", message: "链接可能输入有误，或分享已被撤销。" });
  }
  const problem = shareProblem(share);
  if (problem) return await sendProblem(res, problem);

  const next = String(req.body?.next || "") === "dl" ? "dl" : "";
  const key = `${clientIp(req)}|${share.id}`;
  if (!unlockLimiter.hit(key)) {
    return res.status(429).type("html").send(sharePasswordPage({
      siteName: await siteName(), share, ...passwordPageOpts(share), next, wrong: true, tooMany: true,
    }));
  }
  const password = String(req.body?.password ?? "");
  if (!share.password_hash || !verifyPassword(password, share.password_hash)) {
    return res.status(401).type("html").send(sharePasswordPage({
      siteName: await siteName(), share, ...passwordPageOpts(share), next, wrong: true,
    }));
  }
  unlockLimiter.reset(key);
  markShareUnlocked(req, res, share);
  res.redirect(302, `/f/${share.id}${next === "dl" ? "?dl=1" : ""}`);
}));

// 下载（文件分享 = 下载文件；文件夹分享 = 打包下载整个文件夹）
router.get("/f/:token/download", wrap(async (req, res) => {
  const share = await findShare(req.params.token);
  if (!share) {
    return await sendProblem(res, { status: 404, icon: "ghost", title: "分享链接不存在", message: "链接可能输入有误，或分享已被撤销。" });
  }
  const problem = shareProblem(share);
  if (problem) return await sendProblem(res, problem);
  if (needsPassword(req, share)) return res.redirect(302, `/f/${share.id}`);
  if (share.folder_id) return await doFolderZip(req, res, share, parseSelection(req.query.ids));
  await doDownload(req, res, share);
}));

// 文件夹分享：下载其中的某个文件
router.get("/f/:token/file/:fileId/download", wrap(async (req, res) => {
  const share = await findShare(req.params.token);
  if (!share) {
    return await sendProblem(res, { status: 404, icon: "ghost", title: "分享链接不存在", message: "链接可能输入有误，或分享已被撤销。" });
  }
  const problem = shareProblem(share);
  if (problem) return await sendProblem(res, problem);
  if (needsPassword(req, share)) return res.redirect(302, `/f/${share.id}`);
  if (!share.folder_id) {
    return await sendProblem(res, { status: 404, icon: "ghost", title: "分享链接不存在", message: "链接可能输入有误，或分享已被撤销。" });
  }
  await doFolderFileDownload(req, res, share, req.params.fileId);
}));

// 内联内容：图片/视频/PDF/文本预览读取
router.get("/f/:token/raw", wrap(async (req, res) => {
  const share = await findShare(req.params.token);
  if (!share) return res.status(404).type("text/plain").send("Not Found");
  const problem = shareProblem(share);
  if (problem) return res.status(problem.status).type("text/plain").send(problem.title);
  if (needsPassword(req, share)) return res.status(403).type("text/plain").send("需要输入分享密码");
  if (share.folder_id) return res.status(404).type("text/plain").send("Not Found");

  await streamFile(req, res, {
    key: share.storage_key,
    size: share.file_size,
    mime: share.file_mime || mimeFor(share.file_name),
    filename: share.file_name,
    inline: true,
    cacheControl: "private, max-age=3600",
  });
}));

export default router;
