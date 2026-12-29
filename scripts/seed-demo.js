// 生成演示数据：管理员 + 演示用户 + 若干示例文件/分享/下载记录
// 用法：npm run seed        （可在 .env 里通过 SEED_ADMIN_PASSWORD / SEED_DEMO_PASSWORD 覆盖默认密码）
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { db, setSetting, userCount, audit } from "../server/db.js";
import { nowIso, newId, hashPassword, encryptSecret, formatBytes } from "../server/utils.js";
import { newStorageKey, saveBufferToStorage } from "../server/storage.js";
import { mimeFor, kindOf } from "../server/media.js";
import { DATA_DIR, VERSION } from "../server/config.js";

const demoPassword = process.env.SEED_DEMO_PASSWORD || "demo1234";
const adminPassword = process.env.SEED_ADMIN_PASSWORD || "admin123";

// ---------- 迷你 PNG 生成器（不依赖任何图形库） ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function makePng(w, h, pixel) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = pixel(x, y, w, h);
      raw[row + 1 + x * 3] = r; raw[row + 2 + x * 3] = g; raw[row + 3 + x * 3] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- 1. 管理员 ----------
let admin = await db.prepare("SELECT * FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1").get();
if (!admin) {
  const id = newId(12);
  await db.prepare("INSERT INTO users (id, username, display_name, password_hash, role, created_at, last_login_at) VALUES (?, ?, ?, ?, 'admin', ?, ?)")
    .run(id, "admin", "站长", hashPassword(adminPassword), nowIso(), nowIso());
  admin = await db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if ((await userCount()) === 1 && !(await db.prepare("SELECT 1 FROM settings WHERE key = 'site_name'").get())) await setSetting("site_name", "OmniShare");
  audit(id, "site.setup", "种子脚本初始化站点，管理员 admin", "127.0.0.1");
  console.log(`[seed] 已创建管理员 admin（密码 ${adminPassword}）`);
} else {
  console.log(`[seed] 已存在管理员 ${admin.username}，跳过创建`);
}

// ---------- 2. 演示用户 ----------
let demo = await db.prepare("SELECT * FROM users WHERE username = 'demo'").get();
if (!demo) {
  const id = newId(12);
  await db.prepare("INSERT INTO users (id, username, display_name, password_hash, role, created_at, last_login_at) VALUES (?, 'demo', '演示用户', ?, 'user', ?, ?)")
    .run(id, hashPassword(demoPassword), nowIso(), nowIso());
  demo = await db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  console.log(`[seed] 已创建演示用户 demo（密码 ${demoPassword}）`);
} else {
  console.log("[seed] 已存在演示用户 demo，跳过创建");
}

const existing = (await db.prepare("SELECT COUNT(*) AS c FROM files WHERE owner_id = ?").get(demo.id)).c;
if (existing > 0) {
  console.log(`[seed] 演示用户已有 ${existing} 个文件，跳过文件生成（如需重建请先删除 data 目录）`);
  process.exit(0);
}

// ---------- 3. 示例文件 ----------
async function addFile(name, content, { starred = 0, daysAgo = 0, downloads = 0 } = {}) {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
  const id = newId(16);
  const key = newStorageKey(id);
  const ts = new Date(Date.now() - daysAgo * 86400_000).toISOString();
  const mime = mimeFor(name, "");
  await saveBufferToStorage(buf, key, mime);
  await db.prepare("INSERT INTO files (id, owner_id, name, mime, size, storage_key, sha256, kind, starred, download_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, demo.id, name, mime, buf.length, key, crypto.createHash("sha256").update(buf).digest("hex"), kindOf(name, mime), starred, downloads, ts, ts);
  if (downloads > 0) {
    const ins = db.prepare("INSERT INTO download_logs (file_id, share_id, kind, ip, user_agent, created_at) VALUES (?, NULL, 'download', ?, ?, ?)");
    for (let i = 0; i < downloads; i++) await ins.run(id, "127.0.0.1", "seed-demo", new Date(Date.now() - i * 0.9 * 86400_000).toISOString());
  }
  return await db.prepare("SELECT * FROM files WHERE id = ?").get(id);
}

const welcomeMd = `# 欢迎使用 OmniShare 👋

这是一个**自托管**的多用户文件分享站：分块续传、在线预览、可管理的分享链接、回收站、配额与开放 API 一应俱全。

## 你可以做什么

- 📦 **拖拽上传**：大文件自动分块，断网或关闭页面后，重新选择原文件即可**断点续传**
- 👀 **在线预览**：图片 / HEIC / TIFF / 视频 / 音频 / PDF / Word / Excel / CSV / PPT / Markdown / JSON / 代码 / ZIP / EPUB
- 🔗 **分享链接管理**：每条链接独立设置**密码、有效期、下载次数上限、备注**，随时停用或删除
- 🗑️ **回收站**：误删可恢复，超过保留天数自动清理
- 👥 **多用户与配额**：管理员可为每个账号设置存储上限
- 🧾 **审计与统计**：登录、上传、分享、下载都有记录

## 传个链接试试

1. 在「全部文件」里找到任意文件，点击「分享」
2. 选择有效期，或者点骰子生成一个随机密码
3. 复制链接发给朋友，对方扫码或打开链接即可预览、下载

> 也可以调用开放 API：
>
> \`\`\`bash
> curl -T ./report.zip -H "Authorization: Bearer os_xxx" \\
>   "http://localhost:3000/api/v1/upload?name=report.zip&share=1"
> \`\`\`
`;

const notesTxt = `OmniShare 使用小贴士
====================

1. 单文件默认上限 2 GB（可在管理后台 - 站点设置中调整）。
2. 默认分块大小 4 MB，浏览器端最多 3 个分块并发上传。
3. 上传超过 50 MB 的文档类文件时，分享页不会自动预览，但可以下载。
4. 解压与 Office 预览全部在浏览器本地完成，文件不会离开你的服务器。
5. 删除的文件会先进入回收站，默认保留 30 天。
`;

const snippetJs = `// OmniShare 开放 API 调用示例
const BASE = process.env.OMNISHARE_URL || "http://localhost:3000";
const TOKEN = process.env.OMNISHARE_TOKEN || "os_在你的设置页生成";

export async function uploadFile(filePath, name) {
  const fs = await import("node:fs");
  const body = fs.readFileSync(filePath);
  const res = await fetch(\`\${BASE}/api/v1/upload?name=\${encodeURIComponent(name)}&share=1\`, {
    method: "POST",
    headers: { Authorization: \`Bearer \${TOKEN}\`, "Content-Type": "application/octet-stream" },
    body,
  });
  if (!res.ok) throw new Error(\`上传失败：\${res.status} \${await res.text()}\`);
  return res.json(); // { file, share }
}

export async function listFiles(q = "") {
  const res = await fetch(\`\${BASE}/api/v1/files?q=\${encodeURIComponent(q)}\`, {
    headers: { Authorization: \`Bearer \${TOKEN}\` },
  });
  return (await res.json()).items;
}
`;

const dataJson = JSON.stringify({
  name: "omnishare",
  version: VERSION,
  features: ["chunked-upload", "resume", "preview-15+", "share-links", "trash", "multi-user", "api-tokens", "audit"],
  limits: { maxUploadMB: 2048, defaultQuotaGB: 10, chunkSizeMB: 4 },
  previewKinds: ["image", "heic", "tiff", "video", "audio", "pdf", "docx", "sheet", "csv", "pptx", "markdown", "json", "zip", "epub", "text"],
}, null, 2);

// 生成一张 960x540 的渐变封面图
const banner = makePng(960, 540, (x, y, w, h) => {
  const u = x / w, v = y / h;
  let r = 40 + 170 * u + 30 * v, g = 50 + 60 * (1 - v) + 30 * u, b = 160 + 80 * (1 - u);
  // 太阳
  const dx = x - w * 0.78, dy = y - h * 0.3;
  if (dx * dx + dy * dy < (h * 0.12) ** 2) { r = 255; g = 214; b = 120; }
  // 山
  if (y > h * (0.62 + 0.25 * Math.abs(u - 0.27))) { r = 22; g = 30; b = 78; }
  if (y > h * (0.58 + 0.3 * Math.abs(u - 0.72))) { r = 40 + 30 * v; g = 70 + 20 * v; b = 135; }
  return [Math.min(255, r) | 0, Math.min(255, g) | 0, Math.min(255, b) | 0];
});

const fWelcome = await addFile("欢迎使用 OmniShare.md", welcomeMd, { starred: 1, daysAgo: 3, downloads: 9 });
const fBanner = await addFile("omnishare-banner.png", banner, { daysAgo: 2, downloads: 4 });
const fJson = await addFile("features.json", dataJson, { daysAgo: 1, downloads: 2 });
const fJs = await addFile("api-example.js", snippetJs, { daysAgo: 1 });
const fTxt = await addFile("使用小贴士.txt", notesTxt, { daysAgo: 0 });

// ---------- 4. 示例分享链接 ----------
async function addShare(file, { password = null, expiresInDays = null, maxDownloads = null, disabled = 0, note = "", downloadCount = 0, viewCount = 0 } = {}) {
  let id = newId(10);
  while (await db.prepare("SELECT 1 FROM shares WHERE id = ?").get(id)) id = newId(10);
  const expires = expiresInDays ? new Date(Date.now() + expiresInDays * 86400_000).toISOString() : null;
  await db.prepare("INSERT INTO shares (id, file_id, created_by, password_hash, password_enc, expires_at, max_downloads, download_count, view_count, disabled, note, created_at, last_access_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, file.id, demo.id, password ? hashPassword(password) : null, password ? encryptSecret(password) : null, expires, maxDownloads, downloadCount, viewCount, disabled, note, nowIso(), viewCount ? nowIso() : null);
  return id;
}

const s1 = await addShare(fWelcome, { note: "公开示例 · 永久有效", downloadCount: 8, viewCount: 21 });
const s2 = await addShare(fBanner, { password: "demo123", expiresInDays: 7, maxDownloads: 50, note: "带密码 · 7 天有效", downloadCount: 3, viewCount: 9 });
const s3 = await addShare(fJson, { maxDownloads: 5, note: "限 5 次下载", downloadCount: 2, viewCount: 5 });
const s4 = await addShare(fTxt, { disabled: 1, note: "已停用的链接", viewCount: 1 });

audit(demo.id, "file.upload", "种子脚本生成演示文件 5 个", "127.0.0.1");
audit(demo.id, "share.create", `创建分享链接：${fWelcome.name} → /f/${s1}`, "127.0.0.1");
audit(demo.id, "share.create", `创建分享链接：${fBanner.name} → /f/${s2}`, "127.0.0.1");

const totalSize = [fWelcome, fBanner, fJson, fJs, fTxt].reduce((a, f) => a + f.size, 0);
console.log("\n  ✦ 演示数据已生成");
console.log(`  ➜ 数据目录:   ${DATA_DIR}`);
console.log(`  ➜ 管理员:     admin / ${adminPassword}`);
console.log(`  ➜ 演示用户:   demo / ${demoPassword}（${formatBytes(totalSize)}，5 个文件，4 条分享）`);
console.log(`  ➜ 带密码链接: /f/${s2}  密码 demo123`);
console.log(`  ➜ 已停用链接: /f/${s4}`);
console.log("");
process.exit(0);