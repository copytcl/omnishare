// 管理后台：用户管理、站点设置、数据概览、审计日志
import fs from "node:fs";
import { Router } from "express";
import { db, getAllSettings, setSetting, usedBytesOf, quotaOf, audit, DB_KIND } from "../db.js";
import { requireAdmin } from "../auth.js";
import { serializeUser, shareStatus } from "../serialize.js";
import { hashPassword, nowIso, newId, clientIp, sanitizeFilename, wrap, HttpError } from "../utils.js";
import { removeStorage, uploadTmpDir } from "../storage.js";
import { DATA_DIR } from "../config.js";

const router = Router();
router.use(requireAdmin);

const USERNAME_RE = /^[a-zA-Z0-9_\u4e00-\u9fa5.-]{2,24}$/;

async function adminUserList() {
  const rows = await db.prepare(`
    SELECT u.*,
      (SELECT COALESCE(SUM(size), 0) FROM files f WHERE f.owner_id = u.id AND f.deleted_at IS NULL) AS used_bytes,
      (SELECT COUNT(*) FROM files f WHERE f.owner_id = u.id AND f.deleted_at IS NULL) AS file_count
    FROM users u ORDER BY u.created_at ASC
  `).all();
  return Promise.all(rows.map(async (r) => ({
    ...(await serializeUser(r, { withUsage: false })),
    usedBytes: Number(r.used_bytes),
    quotaBytes: await quotaOf(r),
    fileCount: Number(r.file_count),
  })));
}

function validateQuota(value, field = "quotaBytes") {
  if (value === null) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 100 * 1024 ** 4) throw new HttpError(400, "配额需为 0–100TB 的整数字节数（0 表示不限制）");
  return n;
}

router.get("/users", wrap(async (req, res) => {
  res.json({ users: await adminUserList() });
}));

router.post("/users", wrap(async (req, res) => {
  const { username, password, displayName, role, quotaBytes } = req.body || {};
  if (typeof username !== "string" || !USERNAME_RE.test(username)) throw new HttpError(400, "用户名需为 2–24 位，仅支持中文、字母、数字、下划线、点和短横线");
  if (typeof password !== "string" || password.length < 6) throw new HttpError(400, "密码至少 6 位");
  if (await db.prepare("SELECT 1 FROM users WHERE LOWER(username) = LOWER(?)").get(username)) throw new HttpError(409, "用户名已被占用");
  const r = role === "admin" ? "admin" : "user";
  const quota = quotaBytes === undefined ? null : validateQuota(quotaBytes);

  const id = newId(12);
  await db.prepare("INSERT INTO users (id, username, display_name, password_hash, role, quota_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(id, username, String(displayName || username).trim().slice(0, 40), hashPassword(password), r, quota, nowIso());
  audit(req.user.id, "admin.user.create", `创建用户 ${username}（${r}）`, clientIp(req));
  res.status(201).json({ user: (await adminUserList()).find((u) => u.id === id) });
}));

router.patch("/users/:id", wrap(async (req, res) => {
  const target = await db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
  if (!target) throw new HttpError(404, "用户不存在");
  const body = req.body || {};
  const isSelf = target.id === req.user.id;

  if (isSelf && ((body.role !== undefined && body.role !== target.role) || (body.disabled !== undefined && body.disabled))) {
    throw new HttpError(400, "不能修改自己的角色或停用自己的账号");
  }
  if (body.role !== undefined && !["admin", "user"].includes(body.role)) throw new HttpError(400, "角色不正确");

  // 至少保留一个可用的管理员
  const losingAdmin = target.role === "admin" && !target.disabled && ((body.role !== undefined && body.role !== "admin") || body.disabled);
  if (losingAdmin) {
    const otherAdmins = (await db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND disabled = 0 AND id != ?").get(target.id)).c;
    if (otherAdmins === 0) throw new HttpError(400, "站点至少需要保留一个可用的管理员");
  }

  const sets = [];
  const params = [];
  if (body.displayName !== undefined) {
    if (typeof body.displayName !== "string" || !body.displayName.trim()) throw new HttpError(400, "显示名称不能为空");
    sets.push("display_name = ?"); params.push(body.displayName.trim().slice(0, 40));
  }
  if (body.role !== undefined) { sets.push("role = ?"); params.push(body.role); }
  if (body.quotaBytes !== undefined) { sets.push("quota_bytes = ?"); params.push(validateQuota(body.quotaBytes)); }
  if (body.disabled !== undefined) { sets.push("disabled = ?"); params.push(body.disabled ? 1 : 0); }
  if (body.password !== undefined && body.password !== "") {
    if (typeof body.password !== "string" || body.password.length < 6) throw new HttpError(400, "密码至少 6 位");
    sets.push("password_hash = ?"); params.push(hashPassword(body.password));
  }
  if (sets.length === 0) throw new HttpError(400, "没有可更新的字段");
  await db.prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`).run(...params, target.id);

  // 改了密码 / 停用了账号：让该用户的现有会话全部失效
  if (body.password || body.disabled) {
    await db.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?").run(target.id, req.sessionId || "");
  }
  audit(req.user.id, "admin.user.update", `修改用户 ${target.username}：${Object.keys(body).filter((k) => body[k] !== undefined).join("、")}`, clientIp(req));
  res.json({ user: (await adminUserList()).find((u) => u.id === target.id) });
}));

router.delete("/users/:id", wrap(async (req, res) => {
  const target = await db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
  if (!target) throw new HttpError(404, "用户不存在");
  if (target.id === req.user.id) throw new HttpError(400, "不能删除自己的账号");

  const files = await db.prepare("SELECT storage_key FROM files WHERE owner_id = ?").all(target.id);
  await Promise.all(files.map((f) => removeStorage(f.storage_key)));
  const uploads = await db.prepare("SELECT id FROM uploads WHERE owner_id = ?").all(target.id);
  for (const u of uploads) { try { fs.rmSync(uploadTmpDir(u.id), { recursive: true, force: true }); } catch {} }
  await db.prepare("DELETE FROM users WHERE id = ?").run(target.id); // 外键级联清理文件、分享、令牌、会话

  audit(req.user.id, "admin.user.delete", `删除用户 ${target.username}（含 ${files.length} 个文件）`, clientIp(req));
  res.json({ ok: true });
}));

// ---------- 站点设置 ----------
router.get("/settings", wrap(async (req, res) => {
  const s = await getAllSettings();
  res.json({
    settings: {
      siteName: s.site_name,
      allowRegistration: s.allow_registration === "1",
      inviteCode: s.invite_code || "",
      maxUploadBytes: Number(s.max_upload_bytes),
      defaultQuotaBytes: Number(s.default_quota_bytes),
      trashRetentionDays: Number(s.trash_retention_days),
      chunkSize: Number(s.chunk_size),
    },
  });
}));

router.put("/settings", wrap(async (req, res) => {
  const b = req.body || {};
  const s = await getAllSettings();
  const next = { ...s };

  if (b.siteName !== undefined) {
    const v = String(b.siteName).trim();
    if (!v || v.length > 40) throw new HttpError(400, "站点名称需为 1–40 个字符");
    next.site_name = v;
  }
  if (b.allowRegistration !== undefined) next.allow_registration = b.allowRegistration ? "1" : "0";
  if (b.inviteCode !== undefined) {
    const v = String(b.inviteCode ?? "").trim();
    if (v.length > 32) throw new HttpError(400, "邀请码最长 32 个字符");
    next.invite_code = v;
  }
  if (b.maxUploadBytes !== undefined) {
    const n = Number(b.maxUploadBytes);
    if (!Number.isInteger(n) || n < 1024 * 1024 || n > 100 * 1024 ** 3) throw new HttpError(400, "单文件上限需在 1MB 到 100GB 之间");
    next.max_upload_bytes = String(n);
  }
  if (b.defaultQuotaBytes !== undefined) {
    const n = Number(b.defaultQuotaBytes);
    if (!Number.isInteger(n) || n < 0 || n > 100 * 1024 ** 4) throw new HttpError(400, "默认配额需在 0 到 100TB 之间（0 表示不限制）");
    next.default_quota_bytes = String(n);
  }
  if (b.trashRetentionDays !== undefined) {
    const n = Number(b.trashRetentionDays);
    if (!Number.isInteger(n) || n < 1 || n > 3650) throw new HttpError(400, "回收站保留天数需在 1–3650 之间");
    next.trash_retention_days = String(n);
  }
  if (b.chunkSize !== undefined) {
    const n = Number(b.chunkSize);
    if (!Number.isInteger(n) || n < 256 * 1024 || n > 64 * 1024 * 1024) throw new HttpError(400, "分块大小需在 256KB 到 64MB 之间");
    next.chunk_size = String(n);
  }

  for (const k of ["site_name", "allow_registration", "invite_code", "max_upload_bytes", "default_quota_bytes", "trash_retention_days", "chunk_size"]) {
    if (next[k] !== s[k]) await setSetting(k, next[k]);
  }
  audit(req.user.id, "admin.settings", "更新站点设置", clientIp(req));
  res.json({ ok: true });
}));

// ---------- 数据概览 ----------
router.get("/overview", wrap(async (req, res) => {
  const users = await adminUserList();
  const fileCount = (await db.prepare("SELECT COUNT(*) AS c FROM files WHERE deleted_at IS NULL").get()).c;
  const totalSize = (await db.prepare("SELECT COALESCE(SUM(size), 0) AS s FROM files WHERE deleted_at IS NULL").get()).s;
  const downloads = (await db.prepare("SELECT COUNT(*) AS c FROM download_logs WHERE kind = 'download'").get()).c;
  const allShares = await db.prepare("SELECT * FROM shares").all();
  const activeShares = allShares.filter((s) => shareStatus(s) === "active").length;
  const topFiles = await db.prepare(`
    SELECT f.id, f.name, f.size, f.download_count, u.username
    FROM files f JOIN users u ON u.id = f.owner_id
    WHERE f.deleted_at IS NULL ORDER BY f.download_count DESC, f.created_at DESC LIMIT 8
  `).all();
  const recentAudit = await db.prepare(`
    SELECT a.*, u.username FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 12
  `).all();
  const disk = (() => {
    try {
      const st = fs.statfsSync(DATA_DIR);
      return { available: Number(st.bavail) * Number(st.bsize), total: Number(st.blocks) * Number(st.bsize) };
    } catch { return null; }
  })();

  res.json({
    totals: { users: users.length, files: fileCount, storage: Number(totalSize), downloads: Number(downloads), shares: allShares.length, activeShares, disk },
    users,
    topFiles: topFiles.map((f) => ({ id: f.id, name: f.name, size: Number(f.size), downloadCount: Number(f.download_count), username: f.username })),
    recentAudit: recentAudit.map((a) => ({ id: a.id, username: a.username || "系统", action: a.action, detail: a.detail, ip: a.ip, createdAt: a.created_at })),
  });
}));

router.get("/audit", wrap(async (req, res) => {
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(req.query.pageSize) || 30)));
  const total = (await db.prepare("SELECT COUNT(*) AS c FROM audit_logs").get()).c;
  const rows = await db.prepare(`
    SELECT a.*, u.username FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.id DESC LIMIT ? OFFSET ?
  `).all(pageSize, (page - 1) * pageSize);
  res.json({
    items: rows.map((a) => ({ id: a.id, username: a.username || "系统", action: a.action, detail: a.detail, ip: a.ip, createdAt: a.created_at })),
    total, page, pageSize, pages: Math.max(1, Math.ceil(Number(total) / pageSize)),
  });
}));

// 线上诊断（仅管理员）：看运行环境、生效的存储配置和最近一次请求错误的完整信息
router.get("/diag", wrap(async (req, res) => {
  const cfg = await import("../config.js");
  const { USE_S3, S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_FORCE_PATH_STYLE, S3_PREFIX, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = cfg;
  const { recentErrors } = await import("../diag.js");
  const { storageBackend, listBucketsForDiag, currentBucket } = await import("../storage.js");
  let probe = null;
  if (USE_S3) {
    try {
      const resp = await fetch(S3_ENDPOINT, { method: "HEAD", signal: AbortSignal.timeout(8000) });
      probe = `HTTP ${resp.status}`;
    } catch (e) {
      probe = `${e?.code || e?.name || "ERR"}: ${String(e?.message || e).slice(0, 200)}`;
    }
  }
  res.json({
    savedAt: new Date().toISOString(),
    version: cfg.VERSION,
    runtime: process.versions.bun ? `bun ${process.versions.bun}` : `node ${process.version}`,
    storage: storageBackend,
    db: DB_KIND,
    s3: USE_S3 ? {
      endpoint: S3_ENDPOINT,
      bucket: S3_BUCKET,
      effectiveBucket: currentBucket(),
      region: S3_REGION,
      forcePathStyle: S3_FORCE_PATH_STYLE,
      prefix: S3_PREFIX,
      accessKeyTail: S3_ACCESS_KEY_ID.slice(-4),
      secretLength: S3_SECRET_ACCESS_KEY.length,
      rawEndpoint: String(process.env.S3_ENDPOINT || "").slice(0, 200),
      rawBucket: String(process.env.S3_BUCKET || "").slice(0, 200),
      probe,
    } : null,
    listBuckets: await listBucketsForDiag(),
    recentErrors: recentErrors(),
  });
}));

export default router;