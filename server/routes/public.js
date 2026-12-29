// 公开分享路由：/f/:token 落地页、解锁、下载、内联预览
import { Router } from "express";
import { db, getSetting } from "../db.js";
import { isShareUnlocked, markShareUnlocked, unlockLimiter } from "../auth.js";
import { verifyPassword, nowIso, clientIp, wrap } from "../utils.js";
import { baseUrlOf } from "../serialize.js";
import { streamFile } from "../storage.js";
import { shareStatusPage, sharePasswordPage, sharePage } from "../pages.js";
import { previewKind, mimeFor } from "../media.js";

const router = Router();

async function findShare(token) {
  if (!/^[a-z0-9]{6,32}$/.test(String(token))) return null;
  return await db.prepare(`
    SELECT s.*,
           f.name AS file_name, f.mime AS file_mime, f.size AS file_size, f.created_at AS file_created_at,
           f.storage_key AS storage_key, f.deleted_at AS file_deleted_at,
           u.display_name AS owner_display_name, u.username AS owner_username
    FROM shares s
    JOIN files f ON f.id = s.file_id
    JOIN users u ON u.id = f.owner_id
    WHERE s.id = ?
  `).get(String(token));
}

function siteName() {
  return getSetting("site_name", "OmniShare");
}

/** 检查分享链接状态；正常返回 "ok"，否则返回给访问者看的状态页描述 */
function shareProblem(share) {
  if (share.file_deleted_at) {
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

async function doDownload(req, res, share) {
  if (req.method !== "HEAD") {
    const now = nowIso();
    await db.prepare("UPDATE shares SET download_count = download_count + 1, last_access_at = ? WHERE id = ?").run(now, share.id);
    await db.prepare("UPDATE files SET download_count = download_count + 1 WHERE id = ?").run(share.file_id);
    await db.prepare("INSERT INTO download_logs (file_id, share_id, kind, ip, user_agent, created_at) VALUES (?, ?, 'download', ?, ?, ?)")
      .run(share.file_id, share.id, clientIp(req), String(req.headers["user-agent"] || "").slice(0, 300), now);
  }
  await streamFile(req, res, {
    key: share.storage_key,
    size: share.file_size,
    mime: share.file_mime || mimeFor(share.file_name),
    filename: share.file_name,
    inline: false,
  });
}

// 分享落地页（?dl=1 直接下载）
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
      siteName: await siteName(), share, fileName: share.file_name, fileSize: share.file_size, next,
    }));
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
      siteName: await siteName(), share, fileName: share.file_name, fileSize: share.file_size, next, wrong: true, tooMany: true,
    }));
  }
  const password = String(req.body?.password ?? "");
  if (!share.password_hash || !verifyPassword(password, share.password_hash)) {
    return res.status(401).type("html").send(sharePasswordPage({
      siteName: await siteName(), share, fileName: share.file_name, fileSize: share.file_size, next, wrong: true,
    }));
  }
  unlockLimiter.reset(key);
  markShareUnlocked(req, res, share);
  res.redirect(302, `/f/${share.id}${next === "dl" ? "?dl=1" : ""}`);
}));

// 下载（按钮 / 下载地址）
router.get("/f/:token/download", wrap(async (req, res) => {
  const share = await findShare(req.params.token);
  if (!share) {
    return await sendProblem(res, { status: 404, icon: "ghost", title: "分享链接不存在", message: "链接可能输入有误，或分享已被撤销。" });
  }
  const problem = shareProblem(share);
  if (problem) return await sendProblem(res, problem);
  if (needsPassword(req, share)) return res.redirect(302, `/f/${share.id}`);
  await doDownload(req, res, share);
}));

// 内联内容：图片/视频/PDF/文本预览读取
router.get("/f/:token/raw", wrap(async (req, res) => {
  const share = await findShare(req.params.token);
  if (!share) return res.status(404).type("text/plain").send("Not Found");
  const problem = shareProblem(share);
  if (problem) return res.status(problem.status).type("text/plain").send(problem.title);
  if (needsPassword(req, share)) return res.status(403).type("text/plain").send("需要输入分享密码");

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