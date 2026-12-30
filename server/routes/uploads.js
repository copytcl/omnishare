// 分块上传：初始化 → 逐块 PUT → 合并完成，支持中断后续传
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pipeline } from "node:stream/promises";
import { Transform, Readable } from "node:stream";
import { Router } from "express";
import { db, quotaOf, usedBytesOf, audit, siteLimits } from "../db.js";
import { requireAuth } from "../auth.js";
import { uploadTmpDir, newStorageKey, saveStreamToStorage } from "../storage.js";
import { serializeFile } from "../serialize.js";
import { mimeFor, kindOf } from "../media.js";
import { nowIso, newId, sanitizeFilename, formatBytes, clientIp, wrap, HttpError } from "../utils.js";
import { TMP_DIR, STALE_UPLOAD_HOURS } from "../config.js";

const router = Router();
router.use(requireAuth);

// 被暂停的上传（进程内状态）：暂停期间分块请求返回 409，浏览器后台上传任务会自然结束（不依赖 bf.abort()）
const heldUploads = new Set();
// 每个上传只认最后一次解除暂停后启动的后台任务（job 标识通过分块 URL 的 ?job= 传入），旧任务的分块一律 409
const uploadJobs = new Map();

async function ownUpload(req, id) {
  const row = await db.prepare("SELECT * FROM uploads WHERE id = ? AND owner_id = ?").get(String(id), req.user.id);
  if (!row) throw new HttpError(404, "上传任务不存在或已完成");
  return row;
}

function expectedChunkSize(upload, index) {
  if (index === upload.total_chunks - 1) return upload.size - upload.chunk_size * (upload.total_chunks - 1);
  return upload.chunk_size;
}

function receivedChunks(upload) {
  let names = [];
  try { names = fs.readdirSync(uploadTmpDir(upload.id)); } catch { return []; }
  const set = new Set(names.filter((n) => /^\d+$/.test(n)).map(Number));
  const out = [];
  for (let i = 0; i < upload.total_chunks; i++) if (set.has(i)) out.push(i);
  return out;
}

async function pendingBytes(userId) {
  return (await db.prepare("SELECT COALESCE(SUM(size), 0) AS s FROM uploads WHERE owner_id = ?").get(userId)).s;
}

function serializeUpload(u) {
  return {
    id: u.id,
    name: u.name,
    size: Number(u.size),
    mime: u.mime,
    chunkSize: Number(u.chunk_size),
    totalChunks: Number(u.total_chunks),
    received: receivedChunks(u),
    createdAt: u.created_at,
    updatedAt: u.updated_at,
  };
}

// 初始化上传：校验大小与配额，返回分块方案
router.post("/", wrap(async (req, res) => {
  const { name, size, mime, folderId } = req.body || {};
  const cleanName = sanitizeFilename(name);
  let targetFolder = null;
  if (folderId) {
    const fr = await db.prepare("SELECT id FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(String(folderId), req.user.id);
    if (!fr) throw new HttpError(404, "目标文件夹不存在或已删除");
    targetFolder = fr.id;
  }
  const totalSize = Number(size);
  if (!Number.isInteger(totalSize) || totalSize < 1) throw new HttpError(400, "不支持空文件（0 字节）");
  const limits = await siteLimits();
  if (totalSize > limits.maxUploadBytes) {
    throw new HttpError(413, `单个文件不能超过 ${formatBytes(limits.maxUploadBytes)}`);
  }
  const quota = await quotaOf(req.user);
  const used = (await usedBytesOf(req.user.id)) + (await pendingBytes(req.user.id));
  if (quota > 0 && used + totalSize > quota) {
    throw new HttpError(413, `存储空间不足：剩余 ${formatBytes(Math.max(0, quota - used))}，当前文件 ${formatBytes(totalSize)}`);
  }

  const chunkSize = limits.chunkSize;
  const totalChunks = Math.ceil(totalSize / chunkSize);
  const id = newId(16);
  fs.mkdirSync(uploadTmpDir(id), { recursive: true });
  const now = nowIso();
  await db.prepare("INSERT INTO uploads (id, owner_id, name, mime, size, chunk_size, total_chunks, created_at, updated_at, folder_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, req.user.id, cleanName, mimeFor(cleanName, mime), totalSize, chunkSize, totalChunks, now, now, targetFolder);

  res.status(201).json({ upload: serializeUpload(await db.prepare("SELECT * FROM uploads WHERE id = ?").get(id)) });
}));

// 未完成的上传（用于刷新页面后继续传）
router.get("/", wrap(async (req, res) => {
  const rows = await db.prepare("SELECT * FROM uploads WHERE owner_id = ? ORDER BY updated_at DESC").all(req.user.id);
  res.json({ items: rows.map(serializeUpload).filter((u) => u.received.length < u.totalChunks) });
}));

router.get("/:id", wrap(async (req, res) => {
  const u = await ownUpload(req, req.params.id);
  res.json({ upload: serializeUpload(u) });
}));

// 上传单个分块：请求体为原始二进制，流式落盘，不占内存
router.put("/:id/chunks/:index", wrap(async (req, res) => {
  const upload = await ownUpload(req, req.params.id);
  if (heldUploads.has(upload.id)) throw new HttpError(409, "上传已暂停");
  const allowedJob = uploadJobs.get(upload.id);
  const reqJob = req.query.job ? String(req.query.job) : "";
  if (allowedJob && reqJob && reqJob !== allowedJob) throw new HttpError(409, "该后台上传任务已失效");
  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 0 || index >= upload.total_chunks) throw new HttpError(400, "分块序号超出范围");
  if (!Number.isFinite(Number(req.headers["content-length"])) && req.headers["content-length"] !== undefined) {
    throw new HttpError(400, "缺少 Content-Length");
  }

  const expected = expectedChunkSize(upload, index);
  const dir = uploadTmpDir(upload.id);
  fs.mkdirSync(dir, { recursive: true });
  const finalPath = path.join(dir, String(index));
  const tmpPath = path.join(dir, `${index}.part-${Date.now()}`);
  const declared = Number(req.headers["content-length"]);
  if (Number.isFinite(declared) && declared !== expected) {
    throw new HttpError(400, `分块大小不符：期望 ${expected} 字节，声明 ${declared} 字节`);
  }

  let bytes = 0;
  const limiter = new Transform({
    transform(chunk, _enc, cb) {
      bytes += chunk.length;
      if (bytes > expected) return cb(new HttpError(413, "分块大小超出预期"));
      cb(null, chunk);
    },
  });

  try {
    await pipeline(req, limiter, fs.createWriteStream(tmpPath));
  } catch (e) {
    fs.rmSync(tmpPath, { force: true });
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, "上传中断，请重试该分块");
  }
  if (bytes !== expected) {
    fs.rmSync(tmpPath, { force: true });
    throw new HttpError(400, `分块大小不符：期望 ${expected} 字节，收到 ${bytes} 字节`);
  }
  fs.renameSync(tmpPath, finalPath);
  await db.prepare("UPDATE uploads SET updated_at = ? WHERE id = ?").run(nowIso(), upload.id);
  res.json({ ok: true, index, received: receivedChunks(upload).length, totalChunks: upload.total_chunks });
}));

// 合并所有分块 → 写入正式存储 → 生成文件记录
router.post("/:id/complete", wrap(async (req, res) => {
  const upload = await ownUpload(req, req.params.id);
  const dir = uploadTmpDir(upload.id);
  const missing = [];
  for (let i = 0; i < upload.total_chunks; i++) {
    const p = path.join(dir, String(i));
    if (!fs.existsSync(p) || fs.statSync(p).size !== expectedChunkSize(upload, i)) missing.push(i);
  }
  if (missing.length > 0) {
    return res.status(409).json({ error: "还有分块未上传完成", missing });
  }

  // 合并前再次校验配额（上传期间可能并发传了别的文件）
  const quota = await quotaOf(req.user);
  if (quota > 0 && (await usedBytesOf(req.user.id)) + upload.size > quota) {
    throw new HttpError(413, "存储空间不足，无法完成上传");
  }

  const fileId = newId(16);
  const storageKey = newStorageKey(fileId);

  // 边顺序读取分块、边计算哈希、边写入正式存储：不在临时目录拼出整文件，避免临时盘空间不足
  const hash = crypto.createHash("sha256");
  const hashStream = new Transform({
    transform(chunk, _enc, cb) {
      hash.update(chunk);
      cb(null, chunk);
    },
  });
  const chunkPaths = [];
  for (let i = 0; i < upload.total_chunks; i++) chunkPaths.push(path.join(dir, String(i)));
  async function* concatChunks() {
    for (const p of chunkPaths) {
      const chunkStream = fs.createReadStream(p);
      for await (const c of chunkStream) yield c;
    }
  }
  const body = Readable.from(concatChunks()).pipe(hashStream);
  try {
    await saveStreamToStorage(body, upload.size, storageKey, upload.mime);
  } catch (e) {
    body.destroy();
    throw e;
  }
  const sha256 = hash.digest("hex");

  // 上传期间目标文件夹被删了的话，落到根目录
  let folderId = upload.folder_id || null;
  if (folderId) {
    const fr = await db.prepare("SELECT id FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(folderId, req.user.id);
    if (!fr) folderId = null;
  }
  const now = nowIso();
  await db.prepare("INSERT INTO files (id, owner_id, name, mime, size, storage_key, sha256, kind, created_at, updated_at, folder_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(fileId, req.user.id, upload.name, upload.mime, upload.size, storageKey, sha256, kindOf(upload.name, upload.mime), now, now, folderId);
  await db.prepare("DELETE FROM uploads WHERE id = ?").run(upload.id);
  heldUploads.delete(upload.id);
  uploadJobs.delete(upload.id);
  fs.rmSync(dir, { recursive: true, force: true });
  audit(req.user.id, "file.upload", `上传文件：${upload.name}（${formatBytes(upload.size)}）`, clientIp(req));

  const row = await db.prepare("SELECT * FROM files WHERE id = ?").get(fileId);
  res.status(201).json({ file: serializeFile(row) });
}));

router.delete("/:id", wrap(async (req, res) => {
  const upload = await ownUpload(req, req.params.id);
  heldUploads.delete(upload.id);
  uploadJobs.delete(upload.id);
  fs.rmSync(uploadTmpDir(upload.id), { recursive: true, force: true });
  await db.prepare("DELETE FROM uploads WHERE id = ?").run(upload.id);
  res.json({ ok: true });
}));

// 暂停 / 继续：暂停后该上传的分块请求返回 409，浏览器后台任务随之结束
router.post("/:id/hold", wrap(async (req, res) => {
  const upload = await ownUpload(req, req.params.id);
  heldUploads.add(upload.id);
  res.json({ ok: true });
}));

router.delete("/:id/hold", wrap(async (req, res) => {
  const upload = await ownUpload(req, req.params.id);
  heldUploads.delete(upload.id);
  // 带 ?job=xxx：后续只接受这个后台任务的分块（之前没来得及停下的旧任务会收到 409）
  const job = req.query.job ? String(req.query.job) : "";
  if (job) uploadJobs.set(upload.id, job);
  res.json({ ok: true });
}));

// ---------- 后台清理任务 ----------
export async function cleanupStaleUploads() {
  const cutoff = new Date(Date.now() - STALE_UPLOAD_HOURS * 3600_000).toISOString();
  const rows = await db.prepare("SELECT id FROM uploads WHERE updated_at < ?").all(cutoff);
  for (const r of rows) {
    heldUploads.delete(r.id);
    uploadJobs.delete(r.id);
    fs.rmSync(uploadTmpDir(r.id), { recursive: true, force: true });
    await db.prepare("DELETE FROM uploads WHERE id = ?").run(r.id);
  }
  // 顺手清理没有数据库记录的孤儿目录（比如进程在初始化时崩溃）
  try {
    const alive = new Set((await db.prepare("SELECT id FROM uploads").all()).map((r) => r.id));
    for (const name of fs.readdirSync(TMP_DIR)) {
      if (/^[a-z0-9]{6,40}$/.test(name) && !alive.has(name)) {
        const p = path.join(TMP_DIR, name);
        if (Date.now() - fs.statSync(p).mtimeMs > STALE_UPLOAD_HOURS * 3600_000) fs.rmSync(p, { recursive: true, force: true });
      } else if (name.startsWith("assemble-") && Date.now() - fs.statSync(path.join(TMP_DIR, name)).mtimeMs > 3600_000) {
        fs.rmSync(path.join(TMP_DIR, name), { force: true });
      }
    }
  } catch {}
  return rows.length;
}

export default router;