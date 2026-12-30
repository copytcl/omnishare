// S3 对象存储后端测试：启动一个内存版 S3 兼容服务，验证上传 / Range 预览 / 下载 / 分享 / ZIP / 删除都走桶存储
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import http from "node:http";
import JSZip from "jszip";

// ---------- 极简内存 S3 服务（实现本测试用到的 PUT / GET(Range) / HEAD / DELETE 与 Multipart 分块直传） ----------
const objects = new Map(); // "bucket/key" -> { buf, type }
const multipart = new Map(); // uploadId -> { id, type, parts: Map<partNumber, Buffer> }
let mpSeq = 0;
const s3Requests = [];
const md5 = (buf) => crypto.createHash("md5").update(buf).digest("hex");
const s3Error = (res, status, code, message) => {
  res.writeHead(status, { "content-type": "application/xml" });
  res.end(`<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>${message}</Message></Error>`);
};

const s3 = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  const full = decodeURIComponent(u.pathname).replace(/^\/+/, "");
  const slash = full.indexOf("/");
  const bucket = slash < 0 ? full : full.slice(0, slash);
  const key = slash < 0 ? "" : full.slice(slash + 1);
  const id = `${bucket}/${key}`;
  s3Requests.push(`${req.method} ${id}${req.headers.range ? " " + req.headers.range : ""}`);

  // ---- Multipart Upload ----
  const qUploadId = u.searchParams.get("uploadId");
  if (req.method === "POST" && u.searchParams.has("uploads")) {
    const uploadId = "mp-" + (++mpSeq);
    multipart.set(uploadId, { id, type: String(req.headers["content-type"] || "application/octet-stream"), parts: new Map() });
    req.resume();
    res.writeHead(200, { "content-type": "application/xml" });
    res.end(`<?xml version="1.0" encoding="UTF-8"?><InitiateMultipartUploadResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Bucket>${bucket}</Bucket><Key>${key}</Key><UploadId>${uploadId}</UploadId></InitiateMultipartUploadResult>`);
    return;
  }
  if (req.method === "PUT" && qUploadId) {
    const partNumber = Number(u.searchParams.get("partNumber"));
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const mp = multipart.get(qUploadId);
      if (!mp) return s3Error(res, 404, "NoSuchUpload", "no such upload");
      const buf = Buffer.concat(chunks);
      mp.parts.set(partNumber, buf);
      res.writeHead(200, { ETag: `"${md5(buf)}"` });
      res.end();
    });
    return;
  }
  if (req.method === "POST" && qUploadId) {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const mp = multipart.get(qUploadId);
      if (!mp) return s3Error(res, 404, "NoSuchUpload", "no such upload");
      const body = Buffer.concat(chunks).toString();
      const blocks = body.match(/<Part>[\s\S]*?<\/Part>/g) || [];
      const parts = blocks.map((b) => ({
        n: Number((/<PartNumber>(\d+)<\/PartNumber>/.exec(b) || [])[1]),
        etag: String((/<ETag>([\s\S]*?)<\/ETag>/.exec(b) || [])[1] || "").replace(/&quot;/g, '"'),
      }));
      const bufs = [];
      for (const p of parts.sort((a, b) => a.n - b.n)) {
        const buf = mp.parts.get(p.n);
        if (!buf || `"${md5(buf)}"` !== p.etag) return s3Error(res, 400, "InvalidPart", "bad part " + p.n);
        bufs.push(buf);
      }
      const buf = Buffer.concat(bufs);
      objects.set(mp.id, { buf, type: mp.type });
      multipart.delete(qUploadId);
      res.writeHead(200, { "content-type": "application/xml" });
      res.end(`<?xml version="1.0" encoding="UTF-8"?><CompleteMultipartUploadResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Location>http://localhost/${mp.id}</Location><Bucket>${bucket}</Bucket><Key>${key}</Key><ETag>"${md5(buf)}-${parts.length}"</ETag></CompleteMultipartUploadResult>`);
    });
    return;
  }
  if (req.method === "DELETE" && qUploadId) {
    multipart.delete(qUploadId);
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method === "GET" && u.searchParams.has("uploads")) {
    // ListMultipartUploads（孤儿清理用）：返回当前未完成的分块直传
    res.writeHead(200, { "content-type": "application/xml" });
    const list = [...multipart.entries()].map(([uploadId, mp]) => `<Upload><Key>${mp.id.slice(mp.id.indexOf("/") + 1)}</Key><UploadId>${uploadId}</UploadId><Initiated>${new Date().toISOString()}</Initiated></Upload>`).join("");
    res.end(`<?xml version="1.0" encoding="UTF-8"?><ListMultipartUploadsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Bucket>${bucket}</Bucket><IsTruncated>false</IsTruncated>${list}</ListMultipartUploadsResult>`);
    return;
  }

  if (req.method === "PUT") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const buf = Buffer.concat(chunks);
      objects.set(id, { buf, type: String(req.headers["content-type"] || "application/octet-stream") });
      res.writeHead(200, { ETag: `"${md5(buf)}"` });
      res.end();
    });
    return;
  }
  if (req.method === "DELETE") {
    objects.delete(id);
    res.writeHead(204);
    res.end();
    return;
  }
  const obj = objects.get(id);
  if (!obj) {
    res.writeHead(404, { "content-type": "application/xml" });
    res.end(`<?xml version="1.0" encoding="UTF-8"?><Error><Code>NoSuchKey</Code><Message>not found</Message></Error>`);
    return;
  }
  const baseHeaders = {
    "Content-Type": obj.type,
    "Accept-Ranges": "bytes",
    ETag: `"${crypto.createHash("md5").update(obj.buf).digest("hex")}"`,
  };
  if (req.method === "HEAD") {
    res.writeHead(200, { ...baseHeaders, "Content-Length": String(obj.buf.length) });
    res.end();
    return;
  }
  if (req.method === "GET") {
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d+)-(\d+)$/.exec(range);
      if (!m) { res.writeHead(416); res.end(); return; }
      const start = Number(m[1]);
      const end = Math.min(Number(m[2]), obj.buf.length - 1);
      if (start > end || start >= obj.buf.length) { res.writeHead(416); res.end(); return; }
      const part = obj.buf.subarray(start, end + 1);
      res.writeHead(206, { ...baseHeaders, "Content-Length": String(part.length), "Content-Range": `bytes ${start}-${end}/${obj.buf.length}` });
      res.end(part);
      return;
    }
    res.writeHead(200, { ...baseHeaders, "Content-Length": String(obj.buf.length) });
    res.end(obj.buf);
    return;
  }
  res.writeHead(405);
  res.end();
});

await new Promise((resolve) => s3.listen(0, "127.0.0.1", resolve));
const s3Port = s3.address().port;

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "omnishare-s3-test-"));
process.env.DATA_DIR = dataDir;
process.env.PORT = "0";
process.env.HOST = "127.0.0.1";
process.env.CHUNK_SIZE_MB = "0.25"; // 256KB 分块
process.env.MAX_UPLOAD_MB = "16";
process.env.DEFAULT_QUOTA_MB = "64";
process.env.S3_ENDPOINT = `http://127.0.0.1:${s3Port}`;
process.env.S3_BUCKET = "test-bucket";
process.env.S3_ACCESS_KEY_ID = "test-key";
process.env.S3_SECRET_ACCESS_KEY = "test-secret";
process.env.S3_REGION = "us-east-1";
process.env.S3_FORCE_PATH_STYLE = "1";
process.env.S3_PREFIX = "omnishare";

// 可选：TEST_DATABASE_URL=postgres://... 时改跑 PostgreSQL（见 test/pg-helper.js）
const { useTestDatabase } = await import("./pg-helper.js");
await useTestDatabase();

const { default: app } = await import("../server/index.js");
const { storageBackend } = await import("../server/storage.js");

let server;
let base;
const state = {};

function makeClient() {
  let cookies = new Map();
  const client = async (method, url, body, headers = {}) => {
    const h = { ...headers };
    if (cookies.size) h.cookie = Array.from(cookies.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
    let payload = body;
    const isRaw = body instanceof Uint8Array || typeof body === "string" || body instanceof URLSearchParams;
    if (body !== undefined && body !== null && !isRaw) { h["content-type"] = "application/json"; payload = JSON.stringify(body); }
    const res = await fetch(base + url, { method, headers: h, body: payload === undefined ? undefined : payload, redirect: "manual" });
    const sc = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    for (const line of sc) {
      const [pair, ...attrs] = line.split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq).trim(), val = pair.slice(eq + 1).trim();
      const expired = attrs.some((a) => /max-age=0\b/i.test(a.trim())) || val === "";
      if (expired) cookies.delete(name); else cookies.set(name, val);
    }
    return res;
  };
  client.cookies = cookies;
  client.json = async (method, url, body, headers) => {
    const res = await client(method, url, body, headers);
    let data = null;
    try { data = await res.json(); } catch {}
    return { status: res.status, data, res };
  };
  return client;
}

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
  state.admin = makeClient();
  state.anon = makeClient();
});

after(async () => {
  await new Promise((r) => server.close(r));
  await new Promise((r) => s3.close(r));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("S3 存储后端已启用并初始化站点", async () => {
  assert.equal(storageBackend, "s3", "设置了 S3_* 变量后应使用 S3 后端");
  const r = await state.admin.json("POST", "/api/auth/setup", { username: "admin", password: "admin123", displayName: "站长", siteName: "S3 测试站" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  state.adminId = r.data.user.id;
});

test("分块上传：分块直传 S3（Multipart），本地磁盘不留分块也不留文件", async () => {
  const buf = crypto.randomBytes(12 * 1024 * 1024); // 12MB → 5MB + 5MB + 2MB 三块（S3 要求除最后一块外每块 ≥ 5MB）
  state.bigBuf = buf;
  const init = await state.admin.json("POST", "/api/uploads", { name: "bucket-big.bin", size: buf.length, mime: "application/octet-stream" });
  assert.equal(init.status, 201, JSON.stringify(init.data));
  const up = init.data.upload;
  assert.equal(up.chunkSize, 5 * 1024 * 1024, "对象存储下分块至少 5MB");
  assert.equal(up.totalChunks, 3);
  assert.equal(multipart.size, 1, "初始化后应创建 Multipart Upload");

  for (let idx = 0; idx < 3; idx++) {
    const start = idx * up.chunkSize, end = Math.min(buf.length, start + up.chunkSize);
    const put = await state.admin("PUT", `/api/uploads/${up.id}/chunks/${idx}`, buf.subarray(start, end), { "content-type": "application/octet-stream" });
    assert.equal(put.status, 200);
  }
  // 分块全部在桶里（未合并），本机临时目录没有这个上传的分块
  assert.equal(multipart.get([...multipart.keys()][0]).parts.size, 3, "3 个分块应直传到 S3 Multipart");
  assert.equal(fs.existsSync(path.join(dataDir, "tmp", up.id)), false, "本机临时目录不应有分块文件");

  const done = await state.admin.json("POST", `/api/uploads/${up.id}/complete`);
  assert.equal(done.status, 201, JSON.stringify(done.data));
  assert.equal(done.data.file.size, buf.length);
  assert.equal(done.data.file.sha256, null, "分块直传无法顺序计算整文件 SHA-256");
  assert.equal(multipart.size, 0, "合并后 Multipart Upload 应结束");

  const fileId = done.data.file.id;
  const storageKey = `${fileId.slice(0, 2)}/${fileId}`;
  state.bigFileId = fileId;
  state.bigKey = storageKey;

  const stored = objects.get(`test-bucket/omnishare/${storageKey}`);
  assert.ok(stored, "文件对象应写入桶（带 S3_PREFIX=omnishare）");
  assert.equal(stored.buf.length, buf.length);
  assert.ok(stored.buf.equals(buf), "桶里合并后的内容应与原文件逐字节一致");

  // 本地 data/files 目录应为空 —— 文件本体不落本地磁盘
  const localFiles = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p); else localFiles.push(p);
    }
  })(path.join(dataDir, "files"));
  assert.deepEqual(localFiles, [], "本地 files 目录不应有文件本体");
});

test("对象存储下暂停 / 取消上传：分块 409、中止 Multipart 不留桶内碎片", async () => {
  const buf = crypto.randomBytes(6 * 1024 * 1024); // 5MB + 1MB 两块
  const init = await state.admin.json("POST", "/api/uploads", { name: "cancel-mp.bin", size: buf.length, mime: "application/octet-stream" });
  assert.equal(init.status, 201, JSON.stringify(init.data));
  const up = init.data.upload;
  assert.equal(up.totalChunks, 2);
  assert.equal(multipart.size, 1);
  // 传第 1 块
  const put0 = await state.admin("PUT", `/api/uploads/${up.id}/chunks/0`, buf.subarray(0, up.chunkSize), { "content-type": "application/octet-stream" });
  assert.equal(put0.status, 200);
  assert.deepEqual((await state.admin.json("GET", `/api/uploads/${up.id}`)).data.upload.received, [0]);
  // 暂停：后续分块 409（hold 语义不变）
  assert.equal((await state.admin.json("POST", `/api/uploads/${up.id}/hold`)).status, 200);
  assert.equal((await state.admin("PUT", `/api/uploads/${up.id}/chunks/1`, buf.subarray(up.chunkSize), { "content-type": "application/octet-stream" })).status, 409);
  assert.equal((await state.admin.json("DELETE", `/api/uploads/${up.id}/hold`)).status, 200);
  // 取消：中止 Multipart Upload，桶里不留已传分块碎片
  assert.equal((await state.admin.json("DELETE", `/api/uploads/${up.id}`)).status, 200);
  assert.equal(multipart.size, 0, "取消后 Multipart Upload 应被中止");
  assert.equal((await state.admin.json("GET", "/api/uploads")).data.items.length, 0);
  assert.equal((await state.admin.json("PUT", `/api/uploads/${up.id}/chunks/1`, buf.subarray(up.chunkSize), { "content-type": "application/octet-stream" })).status, 404);
});

test("Range、HEAD 与完整下载都从 S3 读取", async () => {
  const buf = state.bigBuf;
  const part = await state.admin("GET", `/api/files/${state.bigFileId}/raw`, undefined, { range: "bytes=100-199" });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), `bytes 100-199/${buf.length}`);
  assert.equal(part.headers.get("content-length"), "100");
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), buf.subarray(100, 200));

  const head = await state.admin("HEAD", `/api/files/${state.bigFileId}/raw`);
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-length"), String(buf.length));
  assert.equal(head.headers.get("accept-ranges"), "bytes");

  const dl = await state.admin("GET", `/api/files/${state.bigFileId}/download`);
  assert.equal(dl.status, 200);
  assert.match(dl.headers.get("content-disposition"), /attachment/);
  const all = Buffer.from(await dl.arrayBuffer());
  assert.equal(all.length, buf.length);
  assert.equal(crypto.createHash("sha256").update(all).digest("hex"), crypto.createHash("sha256").update(buf).digest("hex"));

  // 确认 Range 头确实发给了 S3
  assert.ok(
    s3Requests.some((x) => x.startsWith(`GET test-bucket/omnishare/${state.bigKey}`) && x.includes("bytes=100-199")),
    "应向 S3 发出带 Range 的 GetObject"
  );
});

test("公开分享页与下载也走 S3", async () => {
  const q = await state.admin.json("POST", `/api/files/${state.bigFileId}/quick-link`);
  assert.equal(q.status, 201);
  const share = q.data.share;

  const dl = await state.anon("GET", `/f/${share.id}?dl=1`);
  assert.equal(dl.status, 200);
  assert.equal((await dl.arrayBuffer()).byteLength, state.bigBuf.length);

  const raw = await state.anon("GET", `/f/${share.id}/raw`, undefined, { range: "bytes=0-9" });
  assert.equal(raw.status, 206);
  assert.deepEqual(Buffer.from(await raw.arrayBuffer()), state.bigBuf.subarray(0, 10));
});

test("批量 ZIP 打包：从 S3 读流并正确归档", async () => {
  const res = await state.admin("POST", "/api/files/zip", { ids: [state.bigFileId] });
  assert.equal(res.status, 200);
  const zipBuf = Buffer.from(await res.arrayBuffer());
  const zip = await JSZip.loadAsync(zipBuf);
  const entry = zip.file("bucket-big.bin");
  assert.ok(entry, "ZIP 内应包含原文件");
  const content = await entry.async("nodebuffer");
  assert.equal(content.length, state.bigBuf.length);
  assert.equal(crypto.createHash("sha256").update(content).digest("hex"), crypto.createHash("sha256").update(state.bigBuf).digest("hex"));
});

test("开放 v1 API：流式上传到 S3、下载、彻底删除同时删桶对象", async () => {
  const created = await state.admin.json("POST", "/api/tokens", { name: "s3-test" });
  assert.equal(created.status, 201);
  const auth = { authorization: `Bearer ${created.data.token}` };
  const raw = makeClient();

  const payload = Buffer.from("S3 直传测试 " + Date.now());
  const up = await raw.json("POST", "/api/v1/upload?name=" + encodeURIComponent("s3-api.txt") + "&share=1", payload, { ...auth, "content-type": "text/plain; charset=utf-8" });
  assert.equal(up.status, 201, JSON.stringify(up.data));
  assert.equal(up.data.file.size, payload.length);
  assert.ok(up.data.share && up.data.share.id);

  const apiId = up.data.file.id;
  const apiKey = `${apiId.slice(0, 2)}/${apiId}`;
  const stored = objects.get(`test-bucket/omnishare/${apiKey}`);
  assert.ok(stored, "v1 上传的对象应在桶里");
  assert.equal(stored.buf.toString(), payload.toString());
  assert.equal(stored.type, "text/plain; charset=utf-8");

  const dl = await raw("GET", `/api/v1/files/${apiId}/download`, undefined, auth);
  assert.equal(dl.status, 200);
  assert.equal(Buffer.from(await dl.arrayBuffer()).toString(), payload.toString());

  // 移入回收站（对象保留）→ 彻底删除（对象从桶里删除）
  assert.equal((await state.admin.json("DELETE", `/api/files/${apiId}`)).status, 200);
  assert.ok(objects.has(`test-bucket/omnishare/${apiKey}`), "移入回收站不应删对象");
  const perm = await state.admin.json("DELETE", `/api/files/${apiId}/permanent`);
  assert.equal(perm.status, 200);
  assert.equal(objects.has(`test-bucket/omnishare/${apiKey}`), false, "彻底删除应删除桶对象");
});

test("桶中对象缺失时返回 404 而不是崩溃", async () => {
  objects.delete(`test-bucket/omnishare/${state.bigKey}`);
  const r = await state.admin.json("GET", `/api/files/${state.bigFileId}/download`);
  assert.equal(r.status, 404);
  assert.ok(r.data.error);
});