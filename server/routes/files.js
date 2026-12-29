// 文件管理：列表、重命名、收藏、回收站、下载、批量 ZIP
import fs from "node:fs";
import { Router } from "express";
import archiver from "archiver";
import { db, quotaOf, usedBytesOf, audit } from "../db.js";
import { requireAuth } from "../auth.js";
import { streamFile, removeStorage, openStorageStream } from "../storage.js";
import { serializeFile } from "../serialize.js";
import { kindOf, mimeFor } from "../media.js";
import { nowIso, sanitizeFilename, likePattern, clientIp, wrap, HttpError } from "../utils.js";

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
  const sortKey = { created: "f.created_at", updated: "f.updated_at", name: "LOWER(f.name)", size: "f.size", downloads: "f.download_count" }[String(req.query.sort || "created")] || "f.created_at";
  const order = String(req.query.order || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(req.query.pageSize) || 24)));

  const where = ["f.owner_id = ?"];
  const params = [req.user.id];
  if (view === "trash") where.push("f.deleted_at IS NOT NULL");
  else where.push("f.deleted_at IS NULL");
  if (view === "starred") where.push("f.starred = 1");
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
    const stmt = db.prepare("UPDATE files SET deleted_at = NULL, updated_at = ? WHERE id = ?");
    for (const r of toRestore) affected += Number((await stmt.run(now, r.id)).changes);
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
router.post("/zip", wrap(async (req, res) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) throw new HttpError(400, "未选择文件");
  if (ids.length > 500) throw new HttpError(400, "一次最多打包 500 个文件");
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
  await db.prepare("UPDATE files SET deleted_at = NULL, updated_at = ? WHERE id = ?").run(nowIso(), row.id);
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