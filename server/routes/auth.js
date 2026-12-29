// 账号相关接口：初始化、登录、注册、退出、改密码、个人资料
import { Router } from "express";
import { db, getSetting, setSetting, userCount, audit } from "../db.js";
import {
  createSession, destroySession, requireAuth, loginLimiter, registerLimiter,
} from "../auth.js";
import { hashPassword, verifyPassword, nowIso, newId, clientIp, wrap } from "../utils.js";
import { serializeUser } from "../serialize.js";

const router = Router();

const USERNAME_RE = /^[a-zA-Z0-9_\u4e00-\u9fa5.-]{2,24}$/;

export async function siteInfo() {
  return {
    name: await getSetting("site_name", "OmniShare"),
    allowRegistration: (await getSetting("allow_registration", "0")) === "1",
    inviteRequired: ((await getSetting("invite_code", "")) || "").trim() !== "",
    trashRetentionDays: Math.max(1, Number(await getSetting("trash_retention_days", "30")) || 30),
  };
}

function validateUsername(username) {
  if (typeof username !== "string" || !USERNAME_RE.test(username)) {
    return "用户名需为 2–24 位，仅支持中文、字母、数字、下划线、点和短横线";
  }
  return null;
}

function validatePassword(password) {
  if (typeof password !== "string" || password.length < 6) return "密码至少 6 位";
  if (password.length > 128) return "密码过长";
  return null;
}

router.get("/me", wrap(async (req, res) => {
  if ((await userCount()) === 0) {
    return res.json({ setupRequired: true, user: null, site: await siteInfo() });
  }
  if (!req.user) return res.json({ user: null, site: await siteInfo() });
  res.json({ user: await serializeUser(req.user), site: await siteInfo() });
}));

// 首次启动：创建管理员账号
router.post("/setup", wrap(async (req, res) => {
  if ((await userCount()) > 0) return res.status(403).json({ error: "站点已完成初始化" });
  const { username, password, displayName, siteName } = req.body || {};
  const uErr = validateUsername(username);
  if (uErr) return res.status(400).json({ error: uErr });
  const pErr = validatePassword(password);
  if (pErr) return res.status(400).json({ error: pErr });

  const id = newId(12);
  await db.prepare("INSERT INTO users (id, username, display_name, password_hash, role, created_at, last_login_at) VALUES (?, ?, ?, ?, 'admin', ?, ?)")
    .run(id, username, String(displayName || username).slice(0, 40), hashPassword(password), nowIso(), nowIso());
  if (typeof siteName === "string" && siteName.trim()) await setSetting("site_name", siteName.trim().slice(0, 40));

  const user = await db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  await createSession(req, res, id);
  audit(id, "site.setup", `初始化站点，管理员 ${username}`, clientIp(req));
  res.json({ user: await serializeUser(user), site: await siteInfo() });
}));

router.post("/login", wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "请输入用户名和密码" });
  }
  const key = `${clientIp(req)}|${username.toLowerCase()}`;
  if (!loginLimiter.hit(key)) return res.status(429).json({ error: "尝试次数过多，请 10 分钟后再试" });

  const user = await db.prepare("SELECT * FROM users WHERE LOWER(username) = LOWER(?)").get(username.trim());
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: "用户名或密码错误" });
  }
  if (user.disabled) return res.status(403).json({ error: "账号已被停用，请联系管理员" });

  loginLimiter.reset(key);
  await createSession(req, res, user.id);
  await db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(nowIso(), user.id);
  audit(user.id, "auth.login", `登录成功`, clientIp(req));
  res.json({ user: await serializeUser(user), site: await siteInfo() });
}));

router.post("/logout", wrap(async (req, res) => {
  await destroySession(req, res);
  res.json({ ok: true });
}));

router.post("/register", wrap(async (req, res) => {
  if ((await getSetting("allow_registration", "0")) !== "1") {
    return res.status(403).json({ error: "站点当前未开放注册" });
  }
  if (!registerLimiter.hit(clientIp(req))) return res.status(429).json({ error: "操作过于频繁，请稍后再试" });

  const { username, password, displayName, inviteCode } = req.body || {};
  const expectedInvite = ((await getSetting("invite_code", "")) || "").trim();
  if (expectedInvite && String(inviteCode || "").trim() !== expectedInvite) {
    return res.status(403).json({ error: "邀请码不正确" });
  }
  const uErr = validateUsername(username);
  if (uErr) return res.status(400).json({ error: uErr });
  const pErr = validatePassword(password);
  if (pErr) return res.status(400).json({ error: pErr });

  const exists = await db.prepare("SELECT id FROM users WHERE LOWER(username) = LOWER(?)").get(username);
  if (exists) return res.status(409).json({ error: "用户名已被占用" });

  const id = newId(12);
  await db.prepare("INSERT INTO users (id, username, display_name, password_hash, role, created_at, last_login_at) VALUES (?, ?, ?, ?, 'user', ?, ?)")
    .run(id, username, String(displayName || username).slice(0, 40), hashPassword(password), nowIso(), nowIso());
  const user = await db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  await createSession(req, res, id);
  audit(id, "auth.register", `新用户注册：${username}`, clientIp(req));
  res.json({ user: await serializeUser(user), site: await siteInfo() });
}));

router.post("/password", requireAuth, wrap(async (req, res) => {
  const { current, next } = req.body || {};
  if (!verifyPassword(String(current || ""), req.user.password_hash)) {
    return res.status(400).json({ error: "当前密码不正确" });
  }
  const pErr = validatePassword(next);
  if (pErr) return res.status(400).json({ error: pErr });

  await db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(next), req.user.id);
  // 其它设备上的登录全部失效，只保留当前会话
  await db.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?").run(req.user.id, req.sessionId);
  audit(req.user.id, "auth.password", "修改了登录密码", clientIp(req));
  res.json({ ok: true });
}));

router.patch("/profile", requireAuth, wrap(async (req, res) => {
  const { displayName } = req.body || {};
  if (typeof displayName !== "string" || !displayName.trim()) return res.status(400).json({ error: "显示名称不能为空" });
  await db.prepare("UPDATE users SET display_name = ? WHERE id = ?").run(displayName.trim().slice(0, 40), req.user.id);
  const user = await db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  res.json({ user: await serializeUser(user) });
}));

export default router;