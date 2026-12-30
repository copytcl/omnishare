// OmniShare 服务入口：Express 应用组装、静态资源、预览库分发、后台任务
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import express from "express";

import { ROOT, PORT, HOST, DATA_DIR, TRUST_PROXY, VERSION } from "./config.js";
import { db, purgeExpiredSessions, userCount, DB_KIND } from "./db.js";
import { attachAuth, csrfGuard } from "./auth.js";
import { HttpError } from "./utils.js";

import authRoutes from "./routes/auth.js";
import uploadRoutes, { cleanupStaleUploads } from "./routes/uploads.js";
import folderRoutes from "./routes/folders.js";
import shareRoutes from "./routes/shares.js";
import fileRoutes from "./routes/files.js";
import adminRoutes from "./routes/admin.js";
import publicRoutes from "./routes/public.js";
import statsRoutes from "./routes/stats.js";
import { tokensRouter, v1Router } from "./routes/tokens.js";
import { purgeTrash } from "./maintenance.js";
import { storageBackend } from "./storage.js";

const app = express();
app.disable("x-powered-by");
if (TRUST_PROXY) app.set("trust proxy", 1);

// ---------- 基础安全响应头 ----------
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

// ---------- 请求体解析 ----------
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: false, limit: "64kb" }));

// ---------- 预览库（只在打开预览时按需加载，不依赖外部 CDN） ----------
const VENDOR_DIR = path.join(ROOT, "node_modules");
const VENDOR = {
  "jszip.js": "jszip/dist/jszip.min.js",
  "mammoth.js": "mammoth/mammoth.browser.min.js",
  "xlsx.js": "xlsx/dist/xlsx.full.min.js",
  "marked.js": "marked/lib/marked.umd.js",
  "purify.js": "dompurify/dist/purify.min.js",
  "epub.js": "epubjs/dist/epub.min.js",
  "heic2any.js": "heic2any/dist/heic2any.min.js",
  "utif.js": "utif/UTIF.js",
  "hljs.js": "@highlightjs/cdn-assets/highlight.min.js",
  "hljs-dark.css": "@highlightjs/cdn-assets/styles/github-dark.min.css",
  "qrcode.js": "qrcode-generator/dist/qrcode.js",
};
app.get("/vendor/:name", (req, res, next) => {
  const rel = VENDOR[req.params.name];
  if (!rel) return next();
  const abs = path.join(VENDOR_DIR, rel);
  if (!fs.existsSync(abs)) return res.status(404).end();
  res.setHeader("Cache-Control", "public, max-age=604800");
  res.type(req.params.name.endsWith(".css") ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8");
  res.sendFile(abs);
});

// ---------- 静态资源 ----------
// index.html 里的 /static/... 带 ?v=<版本号> 作为缓存破坏参数；静态文件本身每次协商缓存（no-cache + ETag），
// 避免升级后手机浏览器继续用旧的 app.js / app.css。
const INDEX_HTML = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8").replaceAll("__V__", VERSION);
app.use("/static", express.static(path.join(ROOT, "public", "assets"), {
  index: false,
  setHeaders: (res) => { res.setHeader("Cache-Control", "no-cache"); },
}));
app.get("/favicon.ico", (req, res) => res.sendFile(path.join(ROOT, "public", "assets", "favicon.svg")));
// Service Worker：必须挂在根路径才能拿到整站作用域；用于后台上传（Background Fetch）
const SW_JS = fs.readFileSync(path.join(ROOT, "public", "sw.js"), "utf8").replaceAll("__V__", VERSION);
app.get("/sw.js", (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Service-Worker-Allowed", "/");
  res.setHeader("Content-Type", "text/javascript; charset=utf-8");
  res.send(SW_JS);
});
app.get("/", (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.type("html").send(INDEX_HTML);
});

// ---------- API 路由 ----------
app.get("/api/health", (req, res) => res.json({ ok: true, name: "OmniShare", version: VERSION, storage: storageBackend, db: DB_KIND, time: new Date().toISOString() }));
app.use("/api", attachAuth, csrfGuard);
app.use("/api/auth", authRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/folders", folderRoutes);
app.use("/api", shareRoutes); // /files/:id/shares、/files/:id/quick-link、/shares…
app.use("/api/files", fileRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/tokens", tokensRouter);
app.use("/api/v1", v1Router);
app.use("/api", statsRoutes);

app.use("/api", (req, res) => res.status(404).json({ error: "接口不存在" }));

// ---------- 公开分享页 ----------
app.use("/", publicRoutes);

// ---------- 404 ----------
app.use((req, res) => {
  res.status(404).type("text/plain; charset=utf-8").send("404 · 页面不存在");
});

// ---------- 统一错误处理 ----------
app.use((err, req, res, _next) => {
  if (res.headersSent) return res.destroy();
  let status = 500;
  let message = "服务器开小差了，请稍后再试";
  if (err instanceof HttpError) {
    status = err.status;
    message = err.message;
  } else if (err?.type === "entity.too.large") {
    status = 413;
    message = "请求体过大";
  } else if (err?.type === "entity.parse.failed") {
    status = 400;
    message = "请求格式不正确";
  } else if (err && (err.$metadata || err.Code || /^S3/i.test(err.name || ""))) {
    // 对象存储（S3 兼容）返回的错误：把错误码透出到界面，方便排查 S3_* 变量或桶权限问题
    status = 502;
    const meta = err.$metadata || {};
    message = `对象存储出错（${err.Code || err.name || "未知错误"}${meta.httpStatusCode ? " / HTTP " + meta.httpStatusCode : ""}）：${String(err.message || "").slice(0, 220)}`;
    console.error("[error] S3:", err.Code || err.name, err.message, err.$metadata);
  } else {
    // 其他未知错误：把错误类型和信息简要透出（私有部署，方便直接在界面定位），完整堆栈进服务日志
    console.error("[error]", err);
    if (err?.code === "ERR_INVALID_URL") {
      message = `配置有误：地址格式不合法（${err.message}）——请检查 S3_ENDPOINT 是否为 https:// 开头的完整网址`;
    } else {
      const detail = err && (err.code || err.name) ? `${err.code || err.name}: ${err.message || ""}` : String(err);
      message = `服务器内部错误：${String(detail).slice(0, 240)}`;
    }
  }
  if (req.path.startsWith("/api/")) return res.status(status).json({ error: message });
  res.status(status).type("text/plain; charset=utf-8").send(message);
});

// ---------- 后台维护任务 ----------
async function runMaintenance() {
  try { await purgeExpiredSessions(); } catch (e) { console.error("[maintenance] sessions:", e.message); }
  try { await cleanupStaleUploads(); } catch (e) { console.error("[maintenance] uploads:", e.message); }
  try { const n = await purgeTrash(); if (n) console.log(`[maintenance] 清理过期回收站文件 ${n} 个`); } catch (e) { console.error("[maintenance] trash:", e.message); }
}

export async function start() {
  runMaintenance();
  const timer = setInterval(runMaintenance, 60 * 60 * 1000);
  timer.unref();
  const firstRun = (await userCount()) === 0;

  const server = app.listen(PORT, HOST, () => {
    console.log(`\n  ✦ OmniShare v${VERSION} 已启动`);
    console.log(`  ➜ 本机访问:   http://localhost:${PORT}`);
    console.log(`  ➜ 数据目录:   ${DATA_DIR}`);
    console.log(`  ➜ 文件存储:   ${storageBackend === "s3" ? "S3 对象存储" : "本地磁盘"}`);
    console.log(`  ➜ 元数据库:   ${DB_KIND === "postgres" ? "PostgreSQL" : "SQLite"}`);
    console.log(firstRun ? "  ➜ 首次使用:   打开页面初始化管理员账号\n" : "  ➜ 已有账号:   打开页面登录\n");
  });
  server.requestTimeout = 0; // 大文件上传/下载可能持续很久，不设整体超时
  server.headersTimeout = 60_000;
  server.keepAliveTimeout = 65_000;

  const shutdown = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await start();
}

export default app;