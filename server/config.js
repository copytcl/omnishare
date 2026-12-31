// 配置与路径：环境变量可覆盖，首次启动时自动创建数据目录与密钥文件
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// 极简 .env 读取：不引入 dotenv，已存在的环境变量优先
(function loadEnvFile() {
  const file = path.join(ROOT, ".env");
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
})();

// ---------- Prisma Compute 平台自动注入的资源变量 ----------
// 在 Prisma Compute 上，平台会给每个服务自动注入一组 COMPOSER_<服务名>_* 变量（数据库、对象存储自动开通，无需手填）：
//   COMPOSER_XXX_DB_URL                → 自动开通的 Prisma Postgres 连接串
//   COMPOSER_XXX_STORE_URL             → 对象存储端点
//   COMPOSER_XXX_STORE_BUCKET          → 桶名
//   COMPOSER_XXX_STORE_ACCESSKEYID     → 访问密钥 ID
//   COMPOSER_XXX_STORE_SECRETACCESSKEY → 访问密钥
//   COMPOSER_XXX_PORT                  → 应用监听端口
//   COMPOSER_XXX_ORIGIN                → 对外访问地址
// 检测到它们、且对应的标准变量（DATABASE_URL / S3_* / PORT / DATA_DIR…）没手动设置时自动采用，
// 在 Prisma Compute 上零配置即可工作；手动设置的标准变量永远优先。
const COMPOSER = (() => {
  const env = process.env;
  const pick = (re) => {
    for (const k of Object.keys(env)) {
      const v = env[k];
      if (re.test(k) && v && String(v).trim()) return String(v);
    }
    return "";
  };
  const dbUrl = pick(/^COMPOSER_.+_DB_URL$/);
  const storeUrl = pick(/^COMPOSER_.+_STORE_URL$/);
  const storeBucket = pick(/^COMPOSER_.+_STORE_BUCKET$/);
  const storeKeyId = pick(/^COMPOSER_.+_STORE_ACCESSKEYID$/);
  const storeSecret = pick(/^COMPOSER_.+_STORE_SECRETACCESSKEY$/);
  const port = pick(/^COMPOSER_.+_PORT$/);
  return {
    active: !!(dbUrl || storeUrl || storeBucket || port),
    dbUrl: clean(dbUrl), storeUrl: clean(storeUrl), storeBucket: clean(storeBucket),
    storeKeyId: clean(storeKeyId), storeSecret: clean(storeSecret), port: clean(port),
  };
})();

function num(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const PORT = num("PORT", Number(COMPOSER.port) > 0 ? Number(COMPOSER.port) : 3000);
export const HOST = process.env.HOST || "0.0.0.0";
// Prisma Compute 没有持久磁盘：未指定 DATA_DIR 时放到系统临时目录，避免往只读的应用目录里写
export const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || (COMPOSER.active ? path.join(os.tmpdir(), "omnishare") : "data"));
export const FILES_DIR = path.join(DATA_DIR, "files");
export const TMP_DIR = path.join(DATA_DIR, "tmp");
export const DB_PATH = path.join(DATA_DIR, "omnishare.db");
export const SECRET_PATH = path.join(DATA_DIR, "secret.key");

// 设置 DATABASE_URL 后使用 PostgreSQL（Prisma Postgres 等）存元数据；不设置则用 DATA_DIR 里的 SQLite
export const DATABASE_URL = clean(process.env.DATABASE_URL) || COMPOSER.dbUrl;

export const CHUNK_SIZE = Math.floor(num("CHUNK_SIZE_MB", 4) * 1024 * 1024);
export const MAX_UPLOAD_BYTES = Math.floor(num("MAX_UPLOAD_MB", 2048) * 1024 * 1024);
export const DEFAULT_QUOTA_BYTES = Math.floor(num("DEFAULT_QUOTA_MB", 10240) * 1024 * 1024);
// 平台变量存在时默认信任反向代理、Cookie 走 HTTPS（Prisma Compute 一定在 HTTPS 反代后面）；显式设 0 可关闭
const envFlag = (name) => {
  const v = process.env[name];
  if (v === undefined || v === "") return COMPOSER.active;
  return v === "1";
};
export const TRUST_PROXY = envFlag("TRUST_PROXY");
export const COOKIE_SECURE = envFlag("COOKIE_SECURE");

// 清理环境变量里常见的粘贴残留：首尾空白、成对引号
function clean(v) {
  let s = String(v || "").trim();
  if (s.length >= 2 && ((s[0] === '"' && s.at(-1) === '"') || (s[0] === "'" && s.at(-1) === "'"))) s = s.slice(1, -1).trim();
  return s;
}

// 对象存储（S3 兼容）：设置这四个变量后，文件本体改存 S3 桶（例如 Prisma Object Store），
// 不上传文件本体到本地磁盘；不设置则继续使用本地磁盘 DATA_DIR/files
// S3_ENDPOINT 容错：漏写 https:// 自动补上；去掉末尾多余的 /
export const S3_ENDPOINT = (() => {
  let s = clean(process.env.S3_ENDPOINT) || COMPOSER.storeUrl;
  if (!s) return "";
  if (/^S3_ENDPOINT=/i.test(s)) s = s.slice("S3_ENDPOINT=".length).trim(); // 粘贴时带上了变量名
  if (!/^https?:\/\//i.test(s)) s = "https://" + s.replace(/^\/+/, "");
  return s.replace(/\/+$/, "");
})();
export const S3_BUCKET = clean(process.env.S3_BUCKET) || COMPOSER.storeBucket;
export const S3_ACCESS_KEY_ID = clean(process.env.S3_ACCESS_KEY_ID) || COMPOSER.storeKeyId;
export const S3_SECRET_ACCESS_KEY = clean(process.env.S3_SECRET_ACCESS_KEY) || COMPOSER.storeSecret;
// Prisma Object Store（t3.storage.dev / Tigris）要求 region=auto 且虚拟主机风格寻址（bucket 在域名里）；
// AWS S3 / R2 也接受 auto。自建 MinIO 这类只支持路径风格的，设 S3_FORCE_PATH_STYLE=1
export const S3_REGION = (process.env.S3_REGION || "auto").trim();
export const S3_FORCE_PATH_STYLE = ["1", "true", "yes"].includes((process.env.S3_FORCE_PATH_STYLE || "").toLowerCase());
export const S3_PREFIX = (process.env.S3_PREFIX || "").replace(/^\/+|\/+$/g, "");
export const USE_S3 = !!(S3_ENDPOINT && S3_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY);

if (COMPOSER.active) {
  const auto = [];
  if (DATABASE_URL && DATABASE_URL === COMPOSER.dbUrl) auto.push("数据库(DATABASE_URL)");
  if (USE_S3 && (S3_ENDPOINT === COMPOSER.storeUrl || S3_BUCKET === COMPOSER.storeBucket)) auto.push("对象存储(S3_*)");
  console.log(`[config] 检测到 Prisma Compute 平台变量（COMPOSER_*），已自动采用：${auto.length ? auto.join("、") : "（手动配置优先）"}，无需手动填写`);
}

export const SESSION_DAYS = 30;
export const SHARE_UNLOCK_DAYS = 7;
export const TRASH_RETENTION_DAYS = 30;
export const STALE_UPLOAD_HOURS = 24;
export const VERSION = "1.0.22";

for (const dir of [DATA_DIR, FILES_DIR, TMP_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

// 服务器密钥：用于加密存储分享密码。首次启动自动生成，请和数据库一起备份
export function getSecret() {
  try {
    const existing = fs.readFileSync(SECRET_PATH, "utf8").trim();
    if (existing.length >= 32) return Buffer.from(existing, "hex");
  } catch {}
  const key = crypto.randomBytes(32);
  fs.writeFileSync(SECRET_PATH, key.toString("hex"), { mode: 0o600 });
  return key;
}
export const SECRET = getSecret();