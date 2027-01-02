// 文件管理：列表（含文件夹）、移动、复制、重命名、收藏、回收站、下载、批量 ZIP
import fs from "node:fs";
import crypto from "node:crypto";
import { Router } from "express";
import archiver from "archiver";
import { db, quotaOf, usedBytesOf, audit } from "../db.js";
import { requireAuth } from "../auth.js";
import { streamFile, removeStorage, openStorageStream, saveStreamToStorage, newStorageKey } from "../storage.js";
import { serializeFile, serializeFolder } from "../serialize.js";
import { kindOf, mimeFor } from "../media.js";
import { nowIso, newId, sanitizeFilename, likePattern, clientIp, wrap, HttpError } from "../utils.js";
import { folderSubtreeIds } from "./folders.js";

const router = Router();
router.use(requireAuth);

async function ownFile(req, id) {
  const row = await db.prepare("SELECT * FROM files WHERE id = ? AND owner_id = ?").get(String(id), req.user.id);
  if (!row) throw new HttpError(404, "文件不存在");
  return row;
}

// ---------- 列表 ----------
router.get("/", wrap(async (req, res) => {
  const view = String(req.query.view || "files"); // files | starred | trash
  const q = String(req.query.q || "").trim().slice(0, 100);
  const kind = String(req.query.kind || "");
  const folderParam = String(req.query.folder || "").trim();
  const sortKey = { created: "f.created_at", updated: "f.updated_at", name: "LOWER(f.name)", size: "f.size", downloads: "f.download_count" }[String(req.query.sort || "created")] || "f.created_at";
  const order = String(req.query.order || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(req.query.pageSize) || 24)));

  // 文件夹上下文：仅「全部文件」视图且未在搜索时生效（搜索结果跨文件夹）
  let folderId = null;
  let currentFolder = null;
  let path = [];
  let folders = [];
  if (view === "files" && !q) {
    if (folderParam && folderParam !== "root") {
      const frow = await db.prepare("SELECT * FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(folderParam, req.user.id);
      if (!frow) throw new HttpError(404, "文件夹不存在或已删除");
      folderId = frow.id;
      currentFolder = serializeFolder(frow);
      const all = await db.prepare("SELECT id, name, parent_id FROM folders WHERE owner_id = ? AND deleted_at IS NULL").all(req.user.id);
      const byId = new Map(all.map((r) => [r.id, r]));
      const seen = new Set();
      let cur = frow;
      while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        path.unshift({ id: cur.id, name: cur.name });
        cur = cur.parent_id ? byId.get(cur.parent_id) : null;
      }
    }
    if (!kind || kind === "all") {
      const fsel = "SELECT fo.*, (SELECT COUNT(*) FROM files cf WHERE cf.folder_id = fo.id AND cf.deleted_at IS NULL) AS file_count, (SELECT COUNT(*) FROM shares sh WHERE sh.folder_id = fo.id AND sh.disabled = 0) AS share_count FROM folders fo";
      const frows = folderId
        ? await db.prepare(fsel + " WHERE fo.owner_id = ? AND fo.deleted_at IS NULL AND fo.parent_id = ? ORDER BY LOWER(fo.name) ASC").all(req.user.id, folderId)
        : await db.prepare(fsel + " WHERE fo.owner_id = ? AND fo.deleted_at IS NULL AND fo.parent_id IS NULL ORDER BY LOWER(fo.name) ASC").all(req.user.id);
      folders = frows.map((r) => serializeFolder(r));
    }
  }

  const where = ["f.owner_id = ?"];
  const params = [req.user.id];
  if (view === "trash") where.push("f.deleted_at IS NOT NULL");
  else where.push("f.deleted_at IS NULL");
  if (view === "starred") where.push("f.starred = 1");
  if (view === "files" && !q) {
    if (folderId) { where.push("f.folder_id = ?"); params.push(folderId); }
    else { where.push("f.folder_id IS NULL"); }
  }
  if (kind && kind !== "all") { where.push("f.kind = ?"); params.push(kind); }
  if (q) { where.push("f.name LIKE ? ESCAPE '\\'"); params.push(likePattern(q)); }
  const whereSql = where.join(" AND ");

  const total = (await db.prepare(`SELECT COUNT(*) AS c FROM files f WHERE ${whereSql}`).get(...params)).c;
  const rows = await db.prepare(`
    SELECT f.*, (SELECT COUNT(*) FROM shares s WHERE s.file_id = f.id AND s.disabled = 0) AS share_count
    FROM files f WHERE ${whereSql}
    ORDER BY ${sortKey} ${order}, f.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, pageSize, (page - 1) * pageSize);

  res.json({
    items: rows.map((r) => serializeFile(r)),
    folders,
    currentFolder,
    path,
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(Number(total) / pageSize)),
  });
}));

// ---------- 回收站清空（注意要放在 /:id 路由前面）----------
router.delete("/trash", wrap(async (req, res) => {
  const rows = await db.prepare("SELECT id, storage_key FROM files WHERE owner_id = ? AND deleted_at IS NOT NULL").all(req.user.id);
  await Promise.all(rows.map((r) => removeStorage(r.storage_key)));
  await db.prepare("DELETE FROM files WHERE owner_id = ? AND deleted_at IS NOT NULL").run(req.user.id);
  audit(req.user.id, "file.trash.empty", `清空回收站，共 ${rows.length} 个文件`, clientIp(req));
  res.json({ ok: true, removed: rows.length });
}));

// ---------- 批量操作 ----------
router.post("/batch", wrap(async (req, res) => {
  const { action, ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) throw new HttpError(400, "未选择文件");
  if (ids.length > 200) throw new HttpError(400, "一次最多操作 200 个文件");
  const placeholders = ids.map(() => "?").join(",");
  const rows = await db.prepare(`SELECT * FROM files WHERE owner_id = ? AND id IN (${placeholders})`).all(req.user.id, ...ids.map(String));
  if (rows.length === 0) throw new HttpError(404, "没有找到可操作的文件");
  const now = nowIso();
  let affected = 0;

  if (action === "trash") {
    const stmt = db.prepare("UPDATE files SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL");
    for (const r of rows) affected += Number((await stmt.run(now, now, r.id)).changes);
    audit(req.user.id, "file.trash", `移入回收站 ${affected} 个文件`, clientIp(req));
  } else if (action === "restore") {
    const toRestore = rows.filter((r) => r.deleted_at);
    const totalSize = toRestore.reduce((s, r) => s + Number(r.size), 0);
    const quota = await quotaOf(req.user);
    if (quota > 0 && (await usedBytesOf(req.user.id)) + totalSize > quota) {
      throw new HttpError(413, "存储空间不足，无法恢复所选文件");
    }
    const liveFolders = new Set((await db.prepare("SELECT id FROM folders WHERE owner_id = ? AND deleted_at IS NULL").all(req.user.id)).map((f) => f.id));
    const stmt = db.prepare("UPDATE files SET deleted_at = NULL, folder_id = ?, updated_at = ? WHERE id = ?");
    for (const r of toRestore) {
      const dest = r.folder_id && liveFolders.has(r.folder_id) ? r.folder_id : null;
      affected += Number((await stmt.run(dest, now, r.id)).changes);
    }
  } else if (action === "delete") {
    const stmt = db.prepare("DELETE FROM files WHERE id = ? AND owner_id = ?");
    for (const r of rows) {
      if (!r.deleted_at) continue; // 只允许彻底删除回收站里的文件
      await removeStorage(r.storage_key);
      affected += Number((await stmt.run(r.id, req.user.id)).changes);
    }
    audit(req.user.id, "file.delete", `彻底删除 ${affected} 个文件`, clientIp(req));
  } else if (action === "star" || action === "unstar") {
    const val = action === "star" ? 1 : 0;
    const stmt = db.prepare("UPDATE files SET starred = ?, updated_at = ? WHERE id = ? AND owner_id = ?");
    for (const r of rows) affected += Number((await stmt.run(val, now, r.id, req.user.id)).changes);
  } else {
    throw new HttpError(400, "不支持的操作");
  }
  res.json({ ok: true, affected });
}));

// ---------- 批量打包下载 ----------
async function streamZip(req, res, ids) {
  const placeholders = ids.map(() => "?").join(",");
  const rows = await db.prepare(`SELECT * FROM files WHERE owner_id = ? AND deleted_at IS NULL AND id IN (${placeholders}) ORDER BY created_at`).all(req.user.id, ...ids.map(String));
  if (rows.length === 0) throw new HttpError(404, "没有可下载的文件");

  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", `attachment; filename="omnishare-${stamp}.zip"`);
  res.setHeader("X-Content-Type-Options", "nosniff");

  const archive = archiver("zip", { store: true }); // 不压缩：省 CPU，大文件打包也很快
  archive.on("warning", (err) => console.error("[zip] warning:", err.message));
  archive.on("error", (err) => {
    console.error("[zip] error:", err.message);
    res.destroy(err);
  });
  res.on("close", () => archive.destroy());
  archive.pipe(res);

  const usedNames = new Map();
  for (const r of rows) {
    let name = r.name;
    const count = (usedNames.get(name) || 0) + 1;
    usedNames.set(name, count);
    if (count > 1) {
      const dot = name.lastIndexOf(".");
      name = dot > 0 ? `${name.slice(0, dot)} (${count})${name.slice(dot)}` : `${name} (${count})`;
    }
    try {
      archive.append(await openStorageStream(r.storage_key), { name });
    } catch (e) {
      console.error("[zip] 跳过不存在文件:", r.name, e.message);
    }
  }
  archive.finalize();
}

router.post("/zip", wrap(async (req, res) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) throw new HttpError(400, "未选择文件");
  if (ids.length > 500) throw new HttpError(400, "一次最多打包 500 个文件");
  await streamZip(req, res, ids.map(String));
}));

// 打包下载票据：POST 换取下载地址，再由浏览器用原生 GET 下载（交给浏览器下载管理器，切后台 / 锁屏也会继续下）
const zipTickets = new Map();
const ZIP_TICKET_TTL_MS = 10 * 60 * 1000;
function pruneZipTickets() { const now = Date.now(); for (const [k, v] of zipTickets) if (v.exp < now) zipTickets.delete(k); }

router.post("/zip-ticket", wrap(async (req, res) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) throw new HttpError(400, "未选择文件");
  if (ids.length > 500) throw new HttpError(400, "一次最多打包 500 个文件");
  pruneZipTickets();
  const ticket = crypto.randomBytes(18).toString("hex");
  zipTickets.set(ticket, { userId: req.user.id, ids: ids.map(String), exp: Date.now() + ZIP_TICKET_TTL_MS });
  res.status(201).json({ ticket, url: "/api/files/zip?ticket=" + ticket });
}));

router.get("/zip", wrap(async (req, res) => {
  pruneZipTickets();
  const rec = zipTickets.get(String(req.query.ticket || ""));
  if (!rec || rec.exp < Date.now()) throw new HttpError(404, "打包下载链接已过期，请重新发起下载");
  if (rec.userId !== req.user.id) throw new HttpError(403, "无权访问这个打包下载");
  await streamZip(req, res, rec.ids);
}));

// ---------- 移动（文件 + 文件夹；targetId 为空表示根目录）----------
router.post("/move", wrap(async (req, res) => {
  const { ids, folderIds, targetId } = req.body || {};
  let target = null;
  if (targetId) {
    const fr = await db.prepare("SELECT * FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(String(targetId), req.user.id);
    if (!fr) throw new HttpError(404, "目标文件夹不存在");
    target = fr.id;
  }
  let affected = 0;
  if (Array.isArray(ids) && ids.length) {
    if (ids.length > 500) throw new HttpError(400, "一次最多操作 500 个文件");
    const ph = ids.map(() => "?").join(",");
    const r = await db.prepare(`UPDATE files SET folder_id = ?, updated_at = ? WHERE owner_id = ? AND deleted_at IS NULL AND id IN (${ph})`)
      .run(target, nowIso(), req.user.id, ...ids.map(String));
    affected += Number(r.changes || 0);
  }
  if (Array.isArray(folderIds) && folderIds.length) {
    for (const fid of folderIds.map(String)) {
      if (fid === target) throw new HttpError(400, "不能把文件夹移动到它自己里面");
      const row = await db.prepare("SELECT * FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(fid, req.user.id);
      if (!row) continue;
      if (target) {
        const subtree = await folderSubtreeIds(req.user.id, fid);
        if (subtree.includes(target)) throw new HttpError(400, "不能把文件夹移动到它自己或它的子文件夹里");
      }
      await db.prepare("UPDATE folders SET parent_id = ?, updated_at = ? WHERE id = ?").run(target, nowIso(), fid);
      affected++;
    }
  }
  if (!affected) throw new HttpError(400, "请选择要移动的文件");
  audit(req.user.id, "file.move", `移动 ${affected} 项到${target ? "文件夹" : "根目录"}`, clientIp(req));
  res.json({ ok: true, affected });
}));

// ---------- 复制文件（生成副本；targetId 省略时复制到原文件夹）----------
function copyNameFor(base, n) {
  const dot = base.lastIndexOf(".");
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : "";
  return stem + (n === 1 ? " (副本)" : ` (副本 ${n})`) + ext;
}

router.post("/copy", wrap(async (req, res) => {
  const { ids, targetId } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) throw new HttpError(400, "未选择文件");
  if (ids.length > 100) throw new HttpError(400, "一次最多复制 100 个文件");
  // 约定：请求体里不带 targetId 字段 = 复制到原文件夹；targetId 为 null/空 = 根目录
  const targetSpecified = targetId !== undefined;
  let target = null;
  if (targetSpecified && targetId) {
    const fr = await db.prepare("SELECT * FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(String(targetId), req.user.id);
    if (!fr) throw new HttpError(404, "目标文件夹不存在");
    target = fr.id;
  }
  const ph = ids.map(() => "?").join(",");
  const rows = await db.prepare(`SELECT * FROM files WHERE owner_id = ? AND deleted_at IS NULL AND id IN (${ph})`).all(req.user.id, ...ids.map(String));
  if (rows.length === 0) throw new HttpError(404, "没有可复制的文件");
  const totalSize = rows.reduce((sum, r) => sum + Number(r.size), 0);
  const quota = await quotaOf(req.user);
  if (quota > 0 && (await usedBytesOf(req.user.id)) + totalSize > quota) {
    throw new HttpError(413, "存储空间不足，无法复制所选文件");
  }

  const nameCache = new Map(); // folderId -> Set(小写文件名)
  const namesIn = async (folder) => {
    const key = folder || "";
    if (nameCache.has(key)) return nameCache.get(key);
    const existing = folder
      ? await db.prepare("SELECT name FROM files WHERE owner_id = ? AND deleted_at IS NULL AND folder_id = ?").all(req.user.id, folder)
      : await db.prepare("SELECT name FROM files WHERE owner_id = ? AND deleted_at IS NULL AND folder_id IS NULL").all(req.user.id);
    const set = new Set(existing.map((r) => String(r.name).toLowerCase()));
    nameCache.set(key, set);
    return set;
  };

  const created = [];
  for (const row of rows) {
    const destFolder = targetSpecified ? target : (row.folder_id || null);
    const used = await namesIn(destFolder);
    let n = 1, name = copyNameFor(row.name, n);
    while (used.has(name.toLowerCase())) { n++; name = copyNameFor(row.name, n); }
    used.add(name.toLowerCase());

    const newFileId = newId(16);
    const newKey = newStorageKey(newFileId);
    const stream = await openStorageStream(row.storage_key);
    await saveStreamToStorage(stream, Number(row.size), newKey, row.mime);
    const now = nowIso();
    await db.prepare("INSERT INTO files (id, owner_id, name, mime, size, storage_key, sha256, kind, created_at, updated_at, folder_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(newFileId, req.user.id, name, row.mime, Number(row.size), newKey, row.sha256 || null, row.kind, now, now, destFolder);
    created.push(await db.prepare("SELECT * FROM files WHERE id = ?").get(newFileId));
  }
  audit(req.user.id, "file.copy", `复制 ${created.length} 个文件`, clientIp(req));
  res.status(201).json({ ok: true, files: created.map((r) => serializeFile(r)) });
}));

router.get("/:id", wrap(async (req, res) => {
  const row = await ownFile(req, req.params.id);
  res.json({ file: serializeFile(row) });
}));

router.patch("/:id", wrap(async (req, res) => {
  const row = await ownFile(req, req.params.id);
  const { name, starred } = req.body || {};
  const sets = [];
  const params = [];
  if (name !== undefined) {
    const clean = sanitizeFilename(name);
    if (!clean) throw new HttpError(400, "文件名不能为空");
    sets.push("name = ?", "mime = ?", "kind = ?", "updated_at = ?");
    params.push(clean, mimeFor(clean, row.mime), kindOf(clean, row.mime), nowIso());
  }
  if (starred !== undefined) {
    sets.push("starred = ?", "updated_at = ?");
    params.push(starred ? 1 : 0, nowIso());
  }
  if (sets.length === 0) throw new HttpError(400, "没有可更新的字段");
  await db.prepare(`UPDATE files SET ${sets.join(", ")} WHERE id = ?`).run(...params, row.id);
  res.json({ file: serializeFile(await db.prepare("SELECT * FROM files WHERE id = ?").get(row.id)) });
}));

router.delete("/:id", wrap(async (req, res) => {
  const row = await ownFile(req, req.params.id);
  if (row.deleted_at) return res.json({ ok: true });
  const now = nowIso();
  await db.prepare("UPDATE files SET deleted_at = ?, updated_at = ? WHERE id = ?").run(now, now, row.id);
  audit(req.user.id, "file.trash", `移入回收站：${row.name}`, clientIp(req));
  res.json({ ok: true });
}));

router.post("/:id/restore", wrap(async (req, res) => {
  const row = await ownFile(req, req.params.id);
  if (!row.deleted_at) return res.json({ ok: true });
  const quota = await quotaOf(req.user);
  if (quota > 0 && (await usedBytesOf(req.user.id)) + Number(row.size) > quota) {
    throw new HttpError(413, "存储空间不足，无法恢复该文件");
  }
  // 原文件夹已删除或不存在时，恢复到根目录
  let folderId = row.folder_id || null;
  if (folderId) {
    const fr = await db.prepare("SELECT id FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(folderId, req.user.id);
    if (!fr) folderId = null;
  }
  await db.prepare("UPDATE files SET deleted_at = NULL, folder_id = ?, updated_at = ? WHERE id = ?").run(folderId, nowIso(), row.id);
  res.json({ file: serializeFile(await db.prepare("SELECT * FROM files WHERE id = ?").get(row.id)) });
}));

router.delete("/:id/permanent", wrap(async (req, res) => {
  const row = await ownFile(req, req.params.id);
  if (!row.deleted_at) throw new HttpError(400, "请先将文件移入回收站");
  await removeStorage(row.storage_key);
  await db.prepare("DELETE FROM files WHERE id = ?").run(row.id);
  audit(req.user.id, "file.delete", `彻底删除：${row.name}`, clientIp(req));
  res.json({ ok: true });
}));

// 所有者在线预览：内联输出，支持 Range
router.get("/:id/raw", wrap(async (req, res) => {
  const row = await ownFile(req, req.params.id);
  if (row.deleted_at) throw new HttpError(404, "文件在回收站中");
  if (req.query.dl === "1") {
    await db.prepare("UPDATE files SET download_count = download_count + 1 WHERE id = ?").run(row.id);
    await db.prepare("INSERT INTO download_logs (file_id, share_id, kind, ip, user_agent, created_at) VALUES (?, NULL, 'download', ?, ?, ?)")
      .run(row.id, clientIp(req), String(req.headers["user-agent"] || "").slice(0, 300), nowIso());
    return await streamFile(req, res, { key: row.storage_key, size: row.size, mime: row.mime, filename: row.name, inline: false });
  }
  await streamFile(req, res, { key: row.storage_key, size: row.size, mime: row.mime, filename: row.name, inline: true, cacheControl: "private, max-age=3600" });
}));

// 所有者下载（计入下载次数）
router.get("/:id/download", wrap(async (req, res) => {
  const row = await ownFile(req, req.params.id);
  if (row.deleted_at) throw new HttpError(404, "文件在回收站中");
  await db.prepare("UPDATE files SET download_count = download_count + 1 WHERE id = ?").run(row.id);
  await db.prepare("INSERT INTO download_logs (file_id, share_id, kind, ip, user_agent, created_at) VALUES (?, NULL, 'download', ?, ?, ?)")
    .run(row.id, clientIp(req), String(req.headers["user-agent"] || "").slice(0, 300), nowIso());
  await streamFile(req, res, { key: row.storage_key, size: row.size, mime: row.mime, filename: row.name, inline: false });
}));

export default router;