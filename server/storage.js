// 文件存储层：默认本地磁盘；设置 S3_* 环境变量后改用 S3 兼容对象存储（Prisma Object Store 等）
// 所有文件以随机 ID 作为存储键，不使用用户文件名做路径，天然免疫路径穿越
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { FILES_DIR, TMP_DIR, USE_S3, S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION, S3_FORCE_PATH_STYLE, S3_PREFIX } from "./config.js";
import { needsSandbox } from "./media.js";

export const storageBackend = USE_S3 ? "s3" : "local";
export { USE_S3 };

let s3 = null;
let Cmd = null;
// 实际使用的桶名：默认取 S3_BUCKET；启动自检发现配置的桶名不存在且只有一个候选桶时自动纠正
let BUCKET = S3_BUCKET;
export function currentBucket() { return BUCKET; }

if (USE_S3) {
  const mod = await import("@aws-sdk/client-s3");
  Cmd = mod;
  s3 = new mod.S3Client({
    endpoint: S3_ENDPOINT,
    region: S3_REGION,
    forcePathStyle: S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
    // 关闭较新 SDK 默认附加的 CRC 校验头和 aws-chunked 编码，兼容各家 S3 兼容存储
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  console.log(`[storage] 使用 S3 对象存储：${S3_ENDPOINT} / ${BUCKET}${S3_PREFIX ? " / " + S3_PREFIX : ""}`);
  // 启动自检：若 S3_BUCKET 不在当前凭据可见的桶列表里（例如从别处复制错/桶重建过），
  // 而列表里恰好只有一个 "user-" 开头的桶（Prisma Object Store 的桶名格式），就自动改用这个桶
  try {
    const out = await s3.send(new Cmd.ListBucketsCommand({}), { abortSignal: AbortSignal.timeout(8000) });
    const names = (out.Buckets || []).map((b) => b.Name).filter(Boolean);
    if (names.length && !names.includes(BUCKET)) {
      const candidates = names.filter((n) => n.startsWith("user-"));
      if (candidates.length === 1) {
        console.log(`[storage] S3_BUCKET=${BUCKET} 不存在于当前凭据的桶列表，自动改用 ${candidates[0]}`);
        BUCKET = candidates[0];
      } else {
        console.warn(`[storage] S3_BUCKET=${BUCKET} 不在桶列表中（可见：${names.join(", ")}）`);
      }
    }
  } catch (e) {
    console.warn("[storage] 启动桶自检失败（忽略）:", e?.Code || e?.name || e?.message || e);
  }
}

function assertKey(key) {
  if (!/^[a-z0-9]{1,4}\/[a-z0-9]{6,40}$/.test(String(key))) throw new Error("非法存储键");
}

function objectKey(key) {
  assertKey(key);
  return S3_PREFIX ? `${S3_PREFIX}/${key}` : key;
}

export function storagePath(key) {
  assertKey(key);
  return path.join(FILES_DIR, key);
}

export function newStorageKey(fileId) {
  return `${fileId.slice(0, 2)}/${fileId}`;
}

function toNodeStream(body) {
  if (!body) return Readable.from([]);
  if (typeof body.pipe === "function") return body;
  if (typeof body.transformToWebStream === "function") return Readable.fromWeb(body.transformToWebStream());
  if (typeof body.getReader === "function") return Readable.fromWeb(body);
  if (body instanceof Uint8Array) return Readable.from([Buffer.from(body)]);
  return body;
}

/** 删除存储中的文件（本地磁盘删除 / S3 DeleteObject）。失败只记录日志，不抛出。 */
export async function removeStorage(key) {
  try {
    if (!USE_S3) {
      fs.rmSync(storagePath(key), { force: true });
      return;
    }
    await s3.send(new Cmd.DeleteObjectCommand({ Bucket: BUCKET, Key: objectKey(key) }));
  } catch (e) {
    console.error("[storage] 删除失败:", key, e.message);
  }
}

/**
 * 把已合并好的临时文件转存进正式存储：
 * 本地 = 原子改名；S3 = PutObject 后删除临时文件。
 */
export async function saveToStorage(tmpPath, key, mime) {
  if (!USE_S3) {
    const dest = storagePath(key);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.renameSync(tmpPath, dest);
    return;
  }
  const stat = fs.statSync(tmpPath);
  const bodyStream = fs.createReadStream(tmpPath);
  try {
    await s3.send(new Cmd.PutObjectCommand({
      Bucket: BUCKET,
      Key: objectKey(key),
      Body: bodyStream,
      ContentLength: stat.size,
      ContentType: mime || "application/octet-stream",
    }));
  } finally {
    bodyStream.destroy();
  }
  fs.rmSync(tmpPath, { force: true });
}

/**
 * 直接把一个可读流写入存储（分块合并时边拼边传，不在磁盘上生成整文件）：
 * 本地 = 流式写目标文件；S3 = PutObject 流式上传，必须提供准确的 ContentLength。
 */
export async function saveStreamToStorage(body, size, key, mime) {
  if (!USE_S3) {
    const dest = storagePath(key);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await pipeline(body, fs.createWriteStream(dest));
    return;
  }
  try {
    await s3.send(new Cmd.PutObjectCommand({
      Bucket: BUCKET,
      Key: objectKey(key),
      Body: body,
      ContentLength: size,
      ContentType: mime || "application/octet-stream",
    }));
  } catch (e) {
    body.destroy?.();
    throw e;
  }
}

// ---------- S3 Multipart Upload：分块直接流式上传到对象存储，不经过本机临时盘 ----------
// S3 规定：除最后一块外，每个分块（part）不小于 5 MB，最多 10000 块
export const S3_MIN_PART_SIZE = 5 * 1024 * 1024;
export const S3_MAX_PARTS = 10000;

/** 初始化分块直传（CreateMultipartUpload），返回 UploadId */
export async function createMultipartUpload(key, mime) {
  const out = await s3.send(new Cmd.CreateMultipartUploadCommand({
    Bucket: BUCKET,
    Key: objectKey(key),
    ContentType: mime || "application/octet-stream",
  }));
  if (!out.UploadId) throw new Error("对象存储未返回 UploadId");
  return out.UploadId;
}

/** 上传一个分块（partNumber 从 1 开始）；body 为可读流或 Buffer，必须正好 contentLength 字节。返回 ETag */
export async function uploadPart(uploadId, key, partNumber, body, contentLength) {
  const out = await s3.send(new Cmd.UploadPartCommand({
    Bucket: BUCKET,
    Key: objectKey(key),
    UploadId: uploadId,
    PartNumber: partNumber,
    Body: body,
    ContentLength: contentLength,
  }));
  if (!out.ETag) throw new Error("对象存储未返回分块 ETag");
  return out.ETag;
}

/** 合并所有分块（CompleteMultipartUpload）；parts: [{ PartNumber, ETag }] 按序号升序 */
export async function completeMultipartUpload(key, uploadId, parts) {
  await s3.send(new Cmd.CompleteMultipartUploadCommand({
    Bucket: BUCKET,
    Key: objectKey(key),
    UploadId: uploadId,
    MultipartUpload: { Parts: parts },
  }));
}

/** 中止未完成的分块直传（取消 / 过期清理），尽力而为，失败只记日志 */
export async function abortMultipartUpload(key, uploadId) {
  if (!USE_S3 || !uploadId) return;
  try {
    await s3.send(new Cmd.AbortMultipartUploadCommand({
      Bucket: BUCKET,
      Key: objectKey(key),
      UploadId: uploadId,
    }));
  } catch (e) {
    // NoSuchUpload 等忽略：目标就是让桶里不残留碎片
    if (e?.Code !== "NoSuchUpload" && e?.name !== "NoSuchUpload") {
      console.warn("[storage] 中止分块直传失败（忽略）:", key, e?.Code || e?.name || e?.message || e);
    }
  }
}

/** 清理桶里没有对应上传记录的孤儿 Multipart Upload（例如初始化时进程崩溃），返回清理数量 */
export async function cleanupOrphanMultipartUploads(activeKeys, olderThanMs = 0) {
  if (!USE_S3) return 0;
  let count = 0;
  try {
    let keyMarker, uploadIdMarker;
    for (let page = 0; page < 50; page++) {
      const out = await s3.send(new Cmd.ListMultipartUploadsCommand({
        Bucket: BUCKET,
        Prefix: S3_PREFIX ? S3_PREFIX + "/" : undefined,
        KeyMarker: keyMarker,
        UploadIdMarker: uploadIdMarker,
      }));
      for (const u of out.Uploads || []) {
        if (!u.Key || !u.UploadId) continue;
        const rawKey = S3_PREFIX && u.Key.startsWith(S3_PREFIX + "/") ? u.Key.slice(S3_PREFIX.length + 1) : u.Key;
        if (activeKeys.has(rawKey)) continue;
        const age = u.Initiated ? Date.now() - new Date(u.Initiated).getTime() : olderThanMs;
        if (age < olderThanMs) continue; // 刚创建、数据库还没来得及写入的跳过
        await abortMultipartUpload(rawKey, u.UploadId);
        count++;
      }
      if (!out.IsTruncated) break;
      keyMarker = out.NextKeyMarker;
      uploadIdMarker = out.NextUploadIdMarker;
    }
  } catch (e) {
    console.warn("[storage] 清理孤儿分块直传失败（忽略）:", e?.message || e);
  }
  return count;
}

/** 直接把一段内存数据写入存储（演示数据脚本用） */
export async function saveBufferToStorage(buf, key, mime) {
  if (!USE_S3) {
    const dest = storagePath(key);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    return;
  }
  await s3.send(new Cmd.PutObjectCommand({
    Bucket: BUCKET,
    Key: objectKey(key),
    Body: buf,
    ContentLength: buf.length,
    ContentType: mime || "application/octet-stream",
  }));
}

/** 打开完整文件的只读流（批量 ZIP 打包等场景用） */
export async function openStorageStream(key) {
  if (!USE_S3) return fs.createReadStream(storagePath(key));
  const resp = await s3.send(new Cmd.GetObjectCommand({ Bucket: BUCKET, Key: objectKey(key) }));
  return toNodeStream(resp.Body);
}

export function uploadTmpDir(uploadId) {
  if (!/^[a-z0-9]{6,40}$/.test(String(uploadId))) throw new Error("非法上传 ID");
  return path.join(TMP_DIR, uploadId);
}

function contentDisposition(type, filename) {
  const ascii = String(filename).replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

function parseRange(rangeHeader, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  let start = 0;
  let end = size - 1;
  if (m[1] === "") {
    const suffix = Number(m[2]);
    if (suffix > 0) start = Math.max(0, size - suffix);
    else return null;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return null;
  return { start, end };
}

/**
 * 流式发送文件，支持 Range（视频拖动进度条、断点下载）与 HEAD。
 * 本地磁盘和 S3 行为一致；调用方负责权限校验。
 */
export async function streamFile(req, res, { key, size, mime, filename, inline = false, cacheControl = "private, no-store" }) {
  if (!USE_S3) {
    try {
      fs.statSync(storagePath(key));
    } catch {
      return res.status(404).json({ error: "文件不存在" });
    }
  }
  const totalSize = Math.max(0, Number(size) || 0);
  const headers = {
    "Content-Type": mime || "application/octet-stream",
    "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", filename),
    "Accept-Ranges": "bytes",
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
  };
  if (needsSandbox(filename, mime)) {
    // 直接打开 HTML/SVG/JS 时放进沙箱，即使被当网页打开也不会执行脚本
    headers["Content-Security-Policy"] = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'";
  }

  if (totalSize === 0) {
    res.writeHead(200, { ...headers, "Content-Length": "0" });
    return res.end();
  }

  let start = 0;
  let end = totalSize - 1;
  let partial = false;
  if (req.headers.range) {
    const parsed = parseRange(req.headers.range, totalSize);
    if (!parsed) {
      res.writeHead(416, { ...headers, "Content-Range": `bytes */${totalSize}` });
      return res.end();
    }
    start = parsed.start;
    end = parsed.end;
    partial = true;
  }

  headers["Content-Length"] = String(end - start + 1);
  if (partial) headers["Content-Range"] = `bytes ${start}-${end}/${totalSize}`;

  if (!USE_S3) {
    res.writeHead(partial ? 206 : 200, headers);
    if (req.method === "HEAD") return res.end();
    const stream = fs.createReadStream(storagePath(key), { start, end });
    stream.on("error", (err) => {
      console.error("[stream] 读取失败:", err.message);
      res.destroy(err);
    });
    res.on("close", () => stream.destroy());
    stream.pipe(res);
    return;
  }

  if (req.method === "HEAD") {
    res.writeHead(partial ? 206 : 200, headers);
    return res.end();
  }

  let resp;
  try {
    resp = await s3.send(new Cmd.GetObjectCommand({
      Bucket: BUCKET,
      Key: objectKey(key),
      Range: `bytes=${start}-${end}`,
    }));
  } catch (e) {
    console.error("[storage] S3 读取失败:", key, e?.name || "", e?.message || e);
    if (!res.headersSent) return res.status(404).json({ error: "文件不存在" });
    return res.destroy(e);
  }

  res.writeHead(partial ? 206 : 200, headers);
  const body = toNodeStream(resp.Body);
  body.on("error", (err) => {
    console.error("[stream] S3 读取失败:", err.message);
    res.destroy(err);
  });
  res.on("close", () => body.destroy && body.destroy());
  body.pipe(res);
}