// 分享链接管理：一条链接一份独立配置（密码、到期时间、下载次数上限、启停）
import { Router } from "express";
import { db, audit } from "../db.js";
import { requireAuth } from "../auth.js";
import { serializeShare, baseUrlOf, shareStatus } from "../serialize.js";
import { nowIso, newId, hashPassword, encryptSecret, decryptSecret, clientIp, wrap, HttpError } from "../utils.js";

const router = Router();
// 注意：本路由挂载在 /api 下，不能在这里全局 requireAuth，否则会拦截其它 /api 路由（包括 /api/v1 的 Bearer 鉴权）；
// 因此每条路由单独加 requireAuth。

async function ownFile(req, id) {
  const row = await db.prepare("SELECT * FROM files WHERE id = ? AND owner_id = ?").get(String(id), req.user.id);
  if (!row) throw new HttpError(404, "文件不存在");
  return row;
}

async function ownShare(req, id) {
  const row = await db.prepare(`
    SELECT s.*, f.name AS file_name, f.size AS file_size, f.kind AS file_kind, f.mime AS file_mime,
           f.deleted_at AS file_deleted_at, f.owner_id AS owner_id
    FROM shares s JOIN files f ON f.id = s.file_id
    WHERE s.id = ? AND f.owner_id = ?
  `).get(String(id), req.user.id);
  if (!row) throw new HttpError(404, "分享链接不存在");
  return row;
}

/** 解析并校验分享配置；partial=true 用于 PATCH（只更新出现的字段） */
function parseShareOptions(body, partial = false) {
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body || {}, k);

  if (has("password")) {
    const pw = body.password;
    if (pw === null || pw === "") {
      out.password_hash = null;
      out.password_enc = null;
    } else if (typeof pw === "string" && pw.length >= 1 && pw.length <= 64) {
      out.password_hash = hashPassword(pw);
      out.password_enc = encryptSecret(pw);
    } else {
      throw new HttpError(400, "分享密码长度需为 1–64 位");
    }
  }
  if (has("expiresAt") || has("expiresInDays")) {
    if (body.expiresInDays !== undefined && body.expiresInDays !== null && body.expiresInDays !== "") {
      const days = Number(body.expiresInDays);
      if (!Number.isFinite(days) || days < 0.01 || days > 3650) throw new HttpError(400, "有效期需在 1 天到 3650 天之间");
      out.expires_at = new Date(Date.now() + days * 86400_000).toISOString();
    } else if (body.expiresAt === null || body.expiresAt === "") {
      out.expires_at = null;
    } else if (body.expiresAt !== undefined) {
      const d = new Date(body.expiresAt);
      if (Number.isNaN(d.getTime())) throw new HttpError(400, "到期时间格式不正确");
      if (d.getTime() <= Date.now()) throw new HttpError(400, "到期时间必须晚于现在");
      out.expires_at = d.toISOString();
    }
  }
  if (has("maxDownloads")) {
    if (body.maxDownloads === null || body.maxDownloads === "") {
      out.max_downloads = null;
    } else {
      const n = Number(body.maxDownloads);
      if (!Number.isInteger(n) || n < 1 || n > 1_000_000) throw new HttpError(400, "下载次数上限需为 1–1000000 的整数");
      out.max_downloads = n;
    }
  }
  if (has("note")) out.note = String(body.note ?? "").trim().slice(0, 100);
  if (has("disabled")) out.disabled = body.disabled ? 1 : 0;

  if (!partial && Object.keys(out).length === 0) return out;
  return out;
}

async function insertShare(file, body, userId) {
  const opts = parseShareOptions(body || {});
  let id = newId(10);
  while (await db.prepare("SELECT 1 FROM shares WHERE id = ?").get(id)) id = newId(10);
  await db.prepare(`
    INSERT INTO shares (id, file_id, created_by, password_hash, password_enc, expires_at, max_downloads, disabled, note, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, file.id, userId,
    opts.password_hash ?? null, opts.password_enc ?? null,
    opts.expires_at ?? null, opts.max_downloads ?? null,
    opts.disabled ?? 0, opts.note ?? "", nowIso()
  );
  return await db.prepare("SELECT * FROM shares WHERE id = ?").get(id);
}

// 某文件的全部分享
router.get("/files/:id/shares", requireAuth, wrap(async (req, res) => {
  const file = await ownFile(req, req.params.id);
  const rows = await db.prepare("SELECT * FROM shares WHERE file_id = ? ORDER BY created_at DESC").all(file.id);
  res.json({ shares: rows.map((s) => serializeShare(s, baseUrlOf(req))) });
}));

// 新建分享
router.post("/files/:id/shares", requireAuth, wrap(async (req, res) => {
  const file = await ownFile(req, req.params.id);
  if (file.deleted_at) throw new HttpError(400, "回收站中的文件不能分享");
  const share = await insertShare(file, req.body || {}, req.user.id);
  audit(req.user.id, "share.create", `创建分享链接：${file.name} → /f/${share.id}`, clientIp(req));
  res.status(201).json({ share: serializeShare(share, baseUrlOf(req)) });
}));

// 一键复制链接用：复用已有的有效分享，没有就新建一条永久链接
router.post("/files/:id/quick-link", requireAuth, wrap(async (req, res) => {
  const file = await ownFile(req, req.params.id);
  if (file.deleted_at) throw new HttpError(400, "回收站中的文件不能分享");
  const existing = (await db.prepare("SELECT * FROM shares WHERE file_id = ? ORDER BY created_at DESC").all(file.id)).find((s) => shareStatus(s) === "active");
  if (existing) return res.json({ share: serializeShare(existing, baseUrlOf(req)), created: false });
  const share = await insertShare(file, {}, req.user.id);
  res.status(201).json({ share: serializeShare(share, baseUrlOf(req)), created: true });
}));

// 我创建的所有分享
router.get("/shares", requireAuth, wrap(async (req, res) => {
  const rows = await db.prepare(`
    SELECT s.*, f.name AS file_name, f.size AS file_size, f.kind AS file_kind, f.mime AS file_mime, f.deleted_at AS file_deleted_at
    FROM shares s JOIN files f ON f.id = s.file_id
    WHERE f.owner_id = ?
    ORDER BY s.created_at DESC
    LIMIT 500
  `).all(req.user.id);
  res.json({ shares: rows.map((s) => serializeShare(s, baseUrlOf(req), { includeFile: true })) });
}));

router.patch("/shares/:id", requireAuth, wrap(async (req, res) => {
  const share = await ownShare(req, req.params.id);
  const opts = parseShareOptions(req.body || {}, true);
  const keys = Object.keys(opts);
  if (keys.length === 0) throw new HttpError(400, "没有可更新的字段");
  await db.prepare(`UPDATE shares SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).run(...keys.map((k) => opts[k]), share.id);
  const updated = await db.prepare("SELECT * FROM shares WHERE id = ?").get(share.id);
  res.json({ share: serializeShare(updated, baseUrlOf(req)) });
}));

router.delete("/shares/:id", requireAuth, wrap(async (req, res) => {
  const share = await ownShare(req, req.params.id);
  await db.prepare("DELETE FROM shares WHERE id = ?").run(share.id);
  audit(req.user.id, "share.delete", `删除分享链接：${share.file_name} → /f/${share.id}`, clientIp(req));
  res.json({ ok: true });
}));

// 查看分享密码原文（仅文件所有者）
router.post("/shares/:id/reveal", requireAuth, wrap(async (req, res) => {
  const share = await ownShare(req, req.params.id);
  res.json({ password: share.password_enc ? decryptSecret(share.password_enc) : null });
}));

export default router;