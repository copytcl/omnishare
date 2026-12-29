// API 令牌管理（/api/tokens）与开放 API（/api/v1，支持 curl 脚本上传）
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Router } from "express";
import { db, quotaOf, usedBytesOf, siteLimits, audit, getSetting } from "../db.js";
import { requireAuth, requireAuthOrToken, createApiToken } from "../auth.js";
import { serializeUser, serializeFile, serializeShare, baseUrlOf } from "../serialize.js";
import { newStorageKey, streamFile, saveToStorage } from "../storage.js";
import { mimeFor, kindOf } from "../media.js";
import { nowIso, newId, sanitizeFilename, formatBytes, likePattern, clientIp, wrap, HttpError } from "../utils.js";
import { TMP_DIR } from "../config.js";

// ---------- 令牌管理 ----------
export const tokensRouter = Router();
tokensRouter.use(requireAuth);

tokensRouter.get("/", wrap(async (req, res) => {
  const rows = await db.prepare("SELECT * FROM api_tokens WHERE user_id = ? ORDER BY created_at DESC").all(req.user.id);
  res.json({ tokens: rows.map((t) => ({ id: t.id, name: t.name, prefix: t.prefix, createdAt: t.created_at, lastUsedAt: t.last_used_at })) });
}));

tokensRouter.post("/", wrap(async (req, res) => {
  const name = String(req.body?.name || "").trim().slice(0, 40) || "默认令牌";
  const { id, token } = await createApiToken(req.user.id, name);
  audit(req.user.id, "token.create", `创建 API 令牌：${name}`, clientIp(req));
  res.status(201).json({ id, token, name, prefix: token.slice(0, 10) + "…", createdAt: nowIso() });
}));

tokensRouter.delete("/:id", wrap(async (req, res) => {
  const r = await db.prepare("DELETE FROM api_tokens WHERE id = ? AND user_id = ?").run(req.params.id, req.user.id);
  if (!r.changes) throw new HttpError(404, "令牌不存在");
  res.json({ ok: true });
}));

// ---------- 开放 API v1 ----------
export const v1Router = Router();
v1Router.use(requireAuthOrToken);

v1Router.get("/me", wrap(async (req, res) => {
  res.json({ user: await serializeUser(req.user), site: { name: await getSetting("site_name", "OmniShare") }, limits: await siteLimits() });
}));

v1Router.get("/files", wrap(async (req, res) => {
  const q = String(req.query.q || "").trim();
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const params = [req.user.id];
  let where = "owner_id = ? AND deleted_at IS NULL";
  if (q) { where += " AND name LIKE ? ESCAPE '\\'"; params.push(likePattern(q)); }
  const rows = await db.prepare(`SELECT * FROM files WHERE ${where} ORDER BY created_at DESC LIMIT ?`).all(...params, limit);
  res.json({ items: rows.map((r) => ({ ...serializeFile(r), rawUrl: `/api/v1/files/${r.id}/raw`, downloadUrl: `/api/v1/files/${r.id}/download` })) });
}));

// 单请求流式上传：curl -T ./file -H "Authorization: Bearer os_xxx" "http://host/api/v1/upload?name=file.zip"
v1Router.post("/upload", wrap(async (req, res) => {
  const rawName = req.query.name || req.headers["x-filename"];
  if (!rawName || typeof rawName !== "string") throw new HttpError(400, "缺少文件名：请在 URL 中携带 ?name=文件名");
  const name = sanitizeFilename(rawName);
  if (!name) throw new HttpError(400, "文件名不合法");

  const declared = Number(req.headers["content-length"]);
  if (!Number.isInteger(declared) || declared < 1) throw new HttpError(411, "需要 Content-Length 请求头（curl -T 会自动携带），且不支持空文件");

  const limits = await siteLimits();
  if (declared > limits.maxUploadBytes) throw new HttpError(413, `单个文件不能超过 ${formatBytes(limits.maxUploadBytes)}`);
  const quota = await quotaOf(req.user);
  const used = (await usedBytesOf(req.user.id)) + (await db.prepare("SELECT COALESCE(SUM(size),0) AS s FROM uploads WHERE owner_id = ?").get(req.user.id)).s;
  if (quota > 0 && used + declared > quota) throw new HttpError(413, `存储空间不足：剩余 ${formatBytes(Math.max(0, quota - used))}`);

  const id = newId(16);
  const key = newStorageKey(id);
  const tmpPath = path.join(TMP_DIR, `api-${id}.part`);
  const hash = crypto.createHash("sha256");
  let bytes = 0;
  const meter = new Transform({
    transform(chunk, _enc, cb) {
      bytes += chunk.length;
      if (bytes > declared) return cb(new HttpError(400, "请求体大小与 Content-Length 不符"));
      hash.update(chunk);
      cb(null, chunk);
    },
  });

  try {
    await pipeline(req, meter, fs.createWriteStream(tmpPath));
  } catch (e) {
    fs.rmSync(tmpPath, { force: true });
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, "上传中断");
  }
  if (bytes !== declared) {
    fs.rmSync(tmpPath, { force: true });
    throw new HttpError(400, "上传不完整，请重试");
  }

  const mime = mimeFor(name, String(req.headers["content-type"] || ""));
  try {
    await saveToStorage(tmpPath, key, mime);
  } catch (e) {
    fs.rmSync(tmpPath, { force: true });
    throw e;
  }

  const now = nowIso();
  await db.prepare("INSERT INTO files (id, owner_id, name, mime, size, storage_key, sha256, kind, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, req.user.id, name, mime, declared, key, hash.digest("hex"), kindOf(name, mime), now, now);
  audit(req.user.id, "file.upload", `API 上传文件：${name}（${formatBytes(declared)}）`, clientIp(req));

  const row = await db.prepare("SELECT * FROM files WHERE id = ?").get(id);
  const out = { file: { ...serializeFile(row), downloadUrl: `/api/v1/files/${id}/download` } };

  // ?share=1 时顺手生成一条永久分享链接
  if (req.query.share === "1") {
    let sid = newId(10);
    while (await db.prepare("SELECT 1 FROM shares WHERE id = ?").get(sid)) sid = newId(10);
    await db.prepare("INSERT INTO shares (id, file_id, created_by, created_at) VALUES (?, ?, ?, ?)").run(sid, id, req.user.id, now);
    out.share = serializeShare(await db.prepare("SELECT * FROM shares WHERE id = ?").get(sid), baseUrlOf(req));
  }
  res.status(201).json(out);
}));

v1Router.post("/files/:id/share", wrap(async (req, res) => {
  const file = await db.prepare("SELECT * FROM files WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(req.params.id, req.user.id);
  if (!file) throw new HttpError(404, "文件不存在");
  let sid = newId(10);
  while (await db.prepare("SELECT 1 FROM shares WHERE id = ?").get(sid)) sid = newId(10);
  await db.prepare("INSERT INTO shares (id, file_id, created_by, created_at) VALUES (?, ?, ?, ?)").run(sid, file.id, req.user.id, nowIso());
  res.status(201).json({ share: serializeShare(await db.prepare("SELECT * FROM shares WHERE id = ?").get(sid), baseUrlOf(req)) });
}));

v1Router.delete("/files/:id", wrap(async (req, res) => {
  const row = await db.prepare("SELECT * FROM files WHERE id = ? AND owner_id = ?").get(req.params.id, req.user.id);
  if (!row) throw new HttpError(404, "文件不存在");
  await db.prepare("UPDATE files SET deleted_at = ?, updated_at = ? WHERE id = ?").run(nowIso(), nowIso(), row.id);
  res.json({ ok: true, message: "已移入回收站" });
}));

// v1 文件下载/预览（令牌或会话均可）
async function sendV1File(req, res, inline) {
  const row = await db.prepare("SELECT * FROM files WHERE id = ? AND owner_id = ?").get(req.params.id, req.user.id);
  if (!row || row.deleted_at) throw new HttpError(404, "文件不存在");
  await streamFile(req, res, { key: row.storage_key, size: row.size, mime: row.mime, filename: row.name, inline });
}
v1Router.get("/files/:id/raw", wrap((req, res) => sendV1File(req, res, true)));
v1Router.get("/files/:id/download", wrap((req, res) => sendV1File(req, res, false)));