// 认证：会话 Cookie、权限中间件、分享解锁 Cookie、API 令牌
import { db } from "./db.js";
import { SESSION_DAYS, COOKIE_SECURE } from "./config.js";
import { nowIso, newId, newToken, sha256Hex, hmacHex, parseCookies, createRateLimiter, clientIp } from "./utils.js";

export const SESSION_COOKIE = "os_sid";

export const loginLimiter = createRateLimiter(10, 10 * 60 * 1000); // 每个 IP+用户名 10 分钟最多 10 次
export const registerLimiter = createRateLimiter(5, 60 * 60 * 1000);
export const unlockLimiter = createRateLimiter(12, 10 * 60 * 1000);

export function cookieString(req, name, value, { maxAge = null, path = "/", httpOnly = true } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, "SameSite=Lax"];
  if (maxAge !== null) parts.push(`Max-Age=${maxAge}`);
  if (httpOnly) parts.push("HttpOnly");
  if (COOKIE_SECURE || req.secure) parts.push("Secure");
  return parts.join("; ");
}

export function setCookie(req, res, name, value, opts) {
  res.append("Set-Cookie", cookieString(req, name, value, opts));
}

export function clearCookie(req, res, name, path = "/") {
  res.append("Set-Cookie", cookieString(req, name, "", { maxAge: 0, path }));
}

export async function createSession(req, res, userId) {
  const token = newToken(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
  await db.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)")
    .run(sha256Hex(token), userId, nowIso(), expiresAt, clientIp(req), String(req.headers["user-agent"] || "").slice(0, 300));
  setCookie(req, res, SESSION_COOKIE, token, { maxAge: SESSION_DAYS * 86400 });
  return token;
}

export async function destroySession(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (token) await db.prepare("DELETE FROM sessions WHERE id = ?").run(sha256Hex(token));
  clearCookie(req, res, SESSION_COOKIE);
}

/** 从 Cookie 解析当前用户（每个请求调用一次） */
export async function attachAuth(req, res, next) {
  req.user = null;
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (token) {
    const sid = sha256Hex(token);
    const row = await db.prepare(`
      SELECT u.*, s.expires_at AS session_expires_at
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ?
    `).get(sid);
    if (row && row.session_expires_at > nowIso() && !row.disabled) {
      req.user = row;
      req.sessionId = sid;
    } else if (row) {
      await db.prepare("DELETE FROM sessions WHERE id = ?").run(sid);
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "请先登录" });
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "请先登录" });
  if (req.user.role !== "admin") return res.status(403).json({ error: "需要管理员权限" });
  next();
}

// ---------- 分享解锁 Cookie ----------
export function shareUnlockCookieName(shareId) {
  return `osu_${shareId}`;
}

export function shareUnlockToken(share) {
  return hmacHex(`unlock:${share.id}:${share.password_hash || ""}`).slice(0, 40);
}

export function isShareUnlocked(req, share) {
  if (!share.password_hash) return true;
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[shareUnlockCookieName(share.id)];
  return !!token && token === shareUnlockToken(share);
}

export function markShareUnlocked(req, res, share) {
  setCookie(req, res, shareUnlockCookieName(share.id), shareUnlockToken(share), { maxAge: 7 * 86400 });
}

// ---------- API 令牌 ----------
export async function createApiToken(userId, name) {
  const raw = "os_" + newToken(28);
  const id = newId(10);
  await db.prepare("INSERT INTO api_tokens (id, user_id, name, prefix, token_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, userId, String(name || "default").slice(0, 40), raw.slice(0, 10) + "…", sha256Hex(raw), nowIso());
  return { id, token: raw };
}

export async function bearerUser(req) {
  const h = req.headers.authorization;
  if (!h || !h.startsWith("Bearer ")) return null;
  const raw = h.slice(7).trim();
  if (!raw) return null;
  const row = await db.prepare(`
    SELECT t.id AS token_id, u.* FROM api_tokens t JOIN users u ON u.id = t.user_id
    WHERE t.token_hash = ?
  `).get(sha256Hex(raw));
  if (!row || row.disabled) return null;
  await db.prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?").run(nowIso(), row.token_id);
  return row;
}

/** 同时接受会话登录与 Bearer 令牌（用于 /api/v1） */
export async function requireAuthOrToken(req, res, next) {
  if (!req.user) {
    const u = await bearerUser(req);
    if (u) req.user = u;
  }
  if (!req.user) return res.status(401).json({ error: "未认证：请登录或携带 Authorization: Bearer <令牌>" });
  next();
}

/** 跨站请求防护：非安全方法必须同源（SameSite Cookie 之外的第二道保险） */
export function csrfGuard(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  // Bearer 令牌请求不受 Cookie 跨站影响
  if (req.headers.authorization?.startsWith("Bearer ")) return next();
  const origin = req.headers.origin;
  if (origin) {
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    let originHost = "";
    try { originHost = new URL(origin).host; } catch {}
    if (originHost && host && originHost !== host) {
      return res.status(403).json({ error: "跨站请求已被拒绝" });
    }
  } else if (req.headers["sec-fetch-site"] === "cross-site") {
    return res.status(403).json({ error: "跨站请求已被拒绝" });
  }
  next();
}