// 分块上传：初始化 → 逐块 PUT → 合并完成，支持中断后续传
// 对象存储（S3）：初始化时 CreateMultipartUpload，每个分块直接流式 UploadPart 进桶，complete 时 CompleteMultipartUpload，
// 分块全程不经过本机临时盘，上传大小不受机器剩余磁盘限制；
// 本地存储：分块先落临时盘，complete 时边合并边写入 files/（升级前未传完的旧任务也走这条路径）。
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pipeline } from "node:stream/promises";
import { Transform, Readable } from "node:stream";
import { Router } from "express";
import { db, quotaOf, usedBytesOf, audit, siteLimits } from "../db.js";
import { requireAuth } from "../auth.js";
import {
  USE_S3, S3_MIN_PART_SIZE, S3_MAX_PARTS,
  uploadTmpDir, newStorageKey, saveStreamToStorage,
  createMultipartUpload, uploadPart, completeMultipartUpload, abortMultipartUpload, cleanupOrphanMultipartUploads,
} from "../storage.js";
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

async function receivedChunks(upload) {
  const out = [];
  if (upload.s3_upload_id) {
    const rows = await db.prepare("SELECT idx FROM upload_parts WHERE upload_id = ?").all(upload.id);
    const set = new Set(rows.map((r) => Number(r.idx)));
    for (let i = 0; i < upload.total_chunks; i++) if (set.has(i)) out.push(i);
    return out;
  }
  let names = [];
  try { names = fs.readdirSync(uploadTmpDir(upload.id)); } catch { return out; }
  const set = new Set(names.filter((n) => /^\d+$/.test(n)).map(Number));
  for (let i = 0; i < upload.total_chunks; i++) if (set.has(i)) out.push(i);
  return out;
}

async function pendingBytes(userId) {
  return (await db.prepare("SELECT COALESCE(SUM(size), 0) AS s FROM uploads WHERE owner_id = ?").get(userId)).s;
}

async function serializeUpload(u) {
  return {
    id: u.id,
    name: u.name,
    size: Number(u.size),
    mime: u.mime,
    chunkSize: Number(u.chunk_size),
    totalChunks: Number(u.total_chunks),
    received: await receivedChunks(u),
    createdAt: u.created_at,
    updatedAt: u.updated_at,
  };
}

// 初始化上传：校验大小与配额，返回分块方案；对象存储模式下同时初始化 Multipart Upload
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

  let chunkSize = limits.chunkSize;
  if (USE_S3) {
    // S3 Multipart 要求：除最后一块外每块不小于 5MB，最多 10000 块
    chunkSize = Math.max(chunkSize, S3_MIN_PART_SIZE);
    const need = Math.ceil(totalSize / S3_MAX_PARTS);
    if (need > chunkSize) chunkSize = Math.ceil(need / (1024 * 1024)) * 1024 * 1024;
  }
  const totalChunks = Math.ceil(totalSize / chunkSize);
  const id = newId(16);
  const cleanMime = mimeFor(cleanName, mime);
  const fileId = newId(16);
  const storageKey = newStorageKey(fileId);

  let s3UploadId = null;
  if (USE_S3) {
    try {
      s3UploadId = await createMultipartUpload(storageKey, cleanMime);
    } catch (e) {
      console.error("[uploads] 初始化对象存储分块上传失败:", e?.Code || e?.name || e?.message || e);
      throw new HttpError(502, "对象存储初始化上传失败，请稍后重试");
    }
  }
  const now = nowIso();
  try {
    await db.prepare("INSERT INTO uploads (id, owner_id, name, mime, size, chunk_size, total_chunks, created_at, updated_at, folder_id, storage_key, s3_upload_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, req.user.id, cleanName, cleanMime, totalSize, chunkSize, totalChunks, now, now, targetFolder, storageKey, s3UploadId);
  } catch (e) {
    if (s3UploadId) await abortMultipartUpload(storageKey, s3UploadId);
    throw e;
  }
  if (!s3UploadId) fs.mkdirSync(uploadTmpDir(id), { recursive: true });

  res.status(201).json({ upload: await serializeUpload(await db.prepare("SELECT * FROM uploads WHERE id = ?").get(id)) });
}));

// 未完成的上传（用于刷新页面后继续传）
router.get("/", wrap(async (req, res) => {
  const rows = await db.prepare("SELECT * FROM uploads WHERE owner_id = ? ORDER BY updated_at DESC").all(req.user.id);
  const items = await Promise.all(rows.map(serializeUpload));
  res.json({ items: items.filter((u) => u.received.length < u.totalChunks) });
}));

router.get("/:id", wrap(async (req, res) => {
  const u = await ownUpload(req, req.params.id);
  res.json({ upload: await serializeUpload(u) });
}));

// 把分块读入内存后整块交给 S3 UploadPart（不落本地盘），成功后在 upload_parts 里记下 ETag。
// 不把请求流直接当 SDK 的 Body：Bun 运行时（Prisma Compute）下 SDK 流式上传会丢末尾数据 / 卡住，
// 传 Buffer 在 Node 和 Bun 下都稳定，并且能精确带上 Content-Length。
// 单块就是 S3 的分块大小（默认至少 5MB，几块并发时内存占用约 并发数 × 分块大小）。
async function putPartToS3(req, upload, index, expected) {
  const chunks = [];
  let bytes = 0;
  try {
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > expected) throw new HttpError(413, "分块大小超出预期");
      chunks.push(chunk);
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, "上传中断，请重试该分块");
  }
  if (bytes !== expected) throw new HttpError(400, `分块大小不符：期望 ${expected} 字节，收到 ${bytes} 字节`);
  const body = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, bytes);
  let etag;
  try {
    etag = await uploadPart(upload.s3_upload_id, upload.storage_key, index + 1, body, expected);
  } catch (e) {
    console.error("[uploads] 对象存储分块上传失败:", upload.id, index, e?.Code || e?.name || e?.message || e);
    throw new HttpError(502, "对象存储写入失败，请重试该分块");
  }
  await db.prepare("INSERT INTO upload_parts (upload_id, idx, etag, size, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(upload_id, idx) DO UPDATE SET etag = excluded.etag, size = excluded.size, created_at = excluded.created_at")
    .run(upload.id, index, etag, bytes, nowIso());
}

// 上传单个分块：请求体为原始二进制（本地存储流式落临时盘；对象存储读入内存后整块传给 S3 Multipart）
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
  const declared = Number(req.headers["content-length"]);
  if (Number.isFinite(declared) && declared !== expected) {
    throw new HttpError(400, `分块大小不符：期望 ${expected} 字节，声明 ${declared} 字节`);
  }

  if (upload.s3_upload_id) {
    await putPartToS3(req, upload, index, expected);
    await db.prepare("UPDATE uploads SET updated_at = ? WHERE id = ?").run(nowIso(), upload.id);
    res.json({ ok: true, index, received: (await receivedChunks(upload)).length, totalChunks: upload.total_chunks });
    return;
  }

  // 本地存储：流式落临时盘，校验长度后原子改名
  const dir = uploadTmpDir(upload.id);
  fs.mkdirSync(dir, { recursive: true });
  const finalPath = path.join(dir, String(index));
  const tmpPath = path.join(dir, `${index}.part-${Date.now()}`);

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
  res.json({ ok: true, index, received: (await receivedChunks(upload)).length, totalChunks: upload.total_chunks });
}));

// 生成文件记录并清理上传任务
async function finishUpload(req, res, upload, { fileId, storageKey, sha256 }) {
  // 上传期间目标文件夹被删了的话，落到根目录
  let folderId = upload.folder_id || null;
  if (folderId) {
    const fr = await db.prepare("SELECT id FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").get(folderId, req.user.id);
    if (!fr) folderId = null;
  }
  const now = nowIso();
  await db.prepare("INSERT INTO files (id, owner_id, name, mime, size, storage_key, sha256, kind, created_at, updated_at, folder_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(fileId, req.user.id, upload.name, upload.mime, upload.size, storageKey, sha256, kindOf(upload.name, upload.mime), now, now, folderId);
  await db.prepare("DELETE FROM upload_parts WHERE upload_id = ?").run(upload.id);
  await db.prepare("DELETE FROM uploads WHERE id = ?").run(upload.id);
  heldUploads.delete(upload.id);
  uploadJobs.delete(upload.id);
  fs.rmSync(uploadTmpDir(upload.id), { recursive: true, force: true });
  audit(req.user.id, "file.upload", `上传文件：${upload.name}（${formatBytes(upload.size)}）`, clientIp(req));

  const row = await db.prepare("SELECT * FROM files WHERE id = ?").get(fileId);
  res.status(201).json({ file: serializeFile(row) });
}

// 合并前再次校验配额（上传期间可能并发传了别的文件）
async function recheckQuota(req, upload) {
  const quota = await quotaOf(req.user);
  if (quota > 0 && (await usedBytesOf(req.user.id)) + upload.size > quota) {
    throw new HttpError(413, "存储空间不足，无法完成上传");
  }
}

// 合并 / 完成上传 → 生成文件记录
router.post("/:id/complete", wrap(async (req, res) => {
  const upload = await ownUpload(req, req.params.id);
  const fileId = upload.storage_key ? String(upload.storage_key).split("/")[1] : newId(16);
  const storageKey = upload.storage_key || newStorageKey(fileId);

  // 对象存储分块直传：校验每块都已上传，让 S3 直接合并，本机不参与数据搬运
  if (upload.s3_upload_id) {
    const rows = await db.prepare("SELECT idx, etag, size FROM upload_parts WHERE upload_id = ?").all(upload.id);
    const byIdx = new Map(rows.map((r) => [Number(r.idx), r]));
    const missing = [];
    for (let i = 0; i < upload.total_chunks; i++) {
      const p = byIdx.get(i);
      if (!p || !p.etag || Number(p.size) !== expectedChunkSize(upload, i)) missing.push(i);
    }
    if (missing.length > 0) {
      return res.status(409).json({ error: "还有分块未上传完成", missing });
    }
    await recheckQuota(req, upload);
    const parts = [];
    for (let i = 0; i < upload.total_chunks; i++) parts.push({ PartNumber: i + 1, ETag: byIdx.get(i).etag });
    try {
      await completeMultipartUpload(storageKey, upload.s3_upload_id, parts);
    } catch (e) {
      console.error("[uploads] 对象存储合并分块失败:", upload.id, e?.Code || e?.name || e?.message || e);
      throw new HttpError(502, "对象存储合并分块失败，请重试");
    }
    // 分块各自流经本机、到达顺序不定，无法顺序计算整文件 SHA-256，这里置空
    await finishUpload(req, res, upload, { fileId, storageKey, sha256: null });
    return;
  }

  // 本地存储（以及升级前残留在临时盘上的旧任务）：检查分块文件齐全
  const dir = uploadTmpDir(upload.id);
  const missing = [];
  for (let i = 0; i < upload.total_chunks; i++) {
    const p = path.join(dir, String(i));
    if (!fs.existsSync(p) || fs.statSync(p).size !== expectedChunkSize(upload, i)) missing.push(i);
  }
  if (missing.length > 0) {
    return res.status(409).json({ error: "还有分块未上传完成", missing });
  }

  await recheckQuota(req, upload);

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
  await finishUpload(req, res, upload, { fileId, storageKey, sha256 });
}));

router.delete("/:id", wrap(async (req, res) => {
  const upload = await ownUpload(req, req.params.id);
  heldUploads.delete(upload.id);
  uploadJobs.delete(upload.id);
  fs.rmSync(uploadTmpDir(upload.id), { recursive: true, force: true });
  await db.prepare("DELETE FROM upload_parts WHERE upload_id = ?").run(upload.id);
  await db.prepare("DELETE FROM uploads WHERE id = ?").run(upload.id);
  // 对象存储分块直传：中止 Multipart Upload，清掉桶里已上传的分块碎片
  if (upload.s3_upload_id && upload.storage_key) await abortMultipartUpload(upload.storage_key, upload.s3_upload_id);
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
  const rows = await db.prepare("SELECT id, storage_key, s3_upload_id FROM uploads WHERE updated_at < ?").all(cutoff);
  for (const r of rows) {
    heldUploads.delete(r.id);
    uploadJobs.delete(r.id);
    fs.rmSync(uploadTmpDir(r.id), { recursive: true, force: true });
    await db.prepare("DELETE FROM upload_parts WHERE upload_id = ?").run(r.id);
    await db.prepare("DELETE FROM uploads WHERE id = ?").run(r.id);
    if (r.s3_upload_id && r.storage_key) await abortMultipartUpload(r.storage_key, r.s3_upload_id);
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
  // 顺手清理桶里的孤儿 Multipart Upload（创建后进程崩溃、数据库里没有记录的），超过过期时间才动
  try {
    const activeRows = await db.prepare("SELECT storage_key FROM uploads WHERE s3_upload_id IS NOT NULL").all();
    const activeKeys = new Set(activeRows.map((r) => r.storage_key).filter(Boolean));
    await cleanupOrphanMultipartUploads(activeKeys, STALE_UPLOAD_HOURS * 3600_000);
  } catch {}
  return rows.length;
}

export default router;
