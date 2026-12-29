// 配置与路径：环境变量可覆盖，首次启动时自动创建数据目录与密钥文件
import fs from "node:fs";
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

function num(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const PORT = num("PORT", 3000);
export const HOST = process.env.HOST || "0.0.0.0";
export const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || "data");
export const FILES_DIR = path.join(DATA_DIR, "files");
export const TMP_DIR = path.join(DATA_DIR, "tmp");
export const DB_PATH = path.join(DATA_DIR, "omnishare.db");
export const SECRET_PATH = path.join(DATA_DIR, "secret.key");

export const CHUNK_SIZE = Math.floor(num("CHUNK_SIZE_MB", 4) * 1024 * 1024);
export const MAX_UPLOAD_BYTES = Math.floor(num("MAX_UPLOAD_MB", 2048) * 1024 * 1024);
export const DEFAULT_QUOTA_BYTES = Math.floor(num("DEFAULT_QUOTA_MB", 10240) * 1024 * 1024);
export const TRUST_PROXY = process.env.TRUST_PROXY === "1";
export const COOKIE_SECURE = process.env.COOKIE_SECURE === "1";

export const SESSION_DAYS = 30;
export const SHARE_UNLOCK_DAYS = 7;
export const TRASH_RETENTION_DAYS = 30;
export const STALE_UPLOAD_HOURS = 24;
export const VERSION = "1.0.0";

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