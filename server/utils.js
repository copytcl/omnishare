// 通用工具：ID、密码哈希、加解密、Cookie、文件名清洗等
import crypto from "node:crypto";
import { SECRET } from "./config.js";

export const nowIso = () => new Date().toISOString();

const ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";
/** 定长小写字母数字 ID（默认 12 位，约 62 bit 熵），用作文件/分享/上传的公开标识 */
export function newId(len = 12) {
  const buf = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += ID_CHARS[buf[i] % ID_CHARS.length];
  return out;
}

export function newToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256Hex(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function hmacHex(input) {
  return crypto.createHmac("sha256", SECRET).update(input).digest("hex");
}

// ---------- 密码 ----------
// 存储格式：scrypt$<salt hex>$<hash hex>，校验用 timingSafeEqual 防止时序攻击
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password, stored) {
  try {
    const [alg, saltHex, hashHex] = String(stored).split("$");
    if (alg !== "scrypt" || !saltHex || !hashHex) return false;
    const expected = Buffer.from(hashHex, "hex");
    const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length, { N: 16384, r: 8, p: 1 });
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

// ---------- 分享密码可逆加密（仅文件所有者可通过接口查看原文） ----------
export function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", SECRET, iv);
  const enc = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64url");
}

export function decryptSecret(payload) {
  if (!payload) return null;
  try {
    const raw = Buffer.from(String(payload), "base64url");
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const enc = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", SECRET, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// ---------- 文件名 ----------
export function sanitizeFilename(name, fallback = "未命名文件") {
  let s = String(name ?? "").replace(/[\u0000-\u001f\u007f]/g, "");
  // 去掉路径部分，浏览器上传时偶尔会带 C:\fakepath\ 或目录
  s = s.split(/[\\/]/).pop() ?? "";
  s = s.trim().replace(/^\.+/, "").slice(0, 180).trim();
  return s || fallback;
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function parseCookies(header) {
  const out = Object.create(null);
  if (!header) return out;
  for (const part of String(header).split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k || k in out) continue;
    try {
      out[k] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[k] = part.slice(i + 1).trim();
    }
  }
  return out;
}

export function clientIp(req) {
  // 只有显式信任反向代理时才读 X-Forwarded-For，避免被伪造
  if (process.env.TRUST_PROXY === "1") {
    const xff = req.headers["x-forwarded-for"];
    if (typeof xff === "string" && xff.trim()) return xff.split(",")[0].trim().slice(0, 64);
  }
  return String(req.socket?.remoteAddress || "").slice(0, 64);
}

export function formatBytes(n) {
  n = Number(n) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  if (n < 1024 ** 4) return `${(n / 1024 ** 3).toFixed(2)} GB`;
  return `${(n / 1024 ** 4).toFixed(2)} TB`;
}

/** 类似 Promise 版的简单内存限流器：每个 key 在 windowMs 内最多 limit 次 */
export function createRateLimiter(limit, windowMs) {
  const buckets = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }, Math.min(windowMs, 60_000)).unref?.();
  return {
    /** 返回 true 表示放行；false 表示已超限 */
    hit(key) {
      const now = Date.now();
      let b = buckets.get(key);
      if (!b || b.resetAt <= now) {
        b = { count: 0, resetAt: now + windowMs };
        buckets.set(key, b);
      }
      b.count++;
      return b.count <= limit;
    },
    reset(key) {
      buckets.delete(key);
    },
  };
}

/** 转义 LIKE 模式中的通配符 */
export function likePattern(q) {
  return `%${String(q).replace(/[\\%_]/g, (m) => "\\" + m)}%`;
}

/** 解析字节范围请求头，返回 { start, end } 或 null（无 Range）/ "invalid" */
export function parseRange(header, size) {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!m) return "invalid";
  let start, end;
  if (m[1] === "" && m[2] === "") return "invalid";
  if (m[1] === "") {
    // bytes=-500 → 最后 500 字节
    const suffix = Number(m[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return "invalid";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return "invalid";
  return { start, end };
}

export function safeJsonParse(text, fallback = null) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

/** Express 5 已自动捕获 async 异常，这里保留包装函数便于统一书写 */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}