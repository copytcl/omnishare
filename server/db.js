// SQLite 数据层：Node.js 用内置 node:sqlite，无需编译原生模块；
// 在 Bun 运行时（如 Prisma Compute）自动回退到 bun:sqlite，接口保持一致
let DatabaseSync;
try {
  ({ DatabaseSync } = await import("node:sqlite"));
} catch {
  const { Database } = await import("bun:sqlite");
  DatabaseSync = class {
    #db;
    constructor(file) {
      this.#db = new Database(file);
    }
    exec(sql) {
      return this.#db.exec(sql);
    }
    prepare(sql) {
      const stmt = this.#db.prepare(sql);
      return {
        run: (...args) => stmt.run(...args),
        get: (...args) => stmt.get(...args),
        all: (...args) => stmt.all(...args),
      };
    }
    close() {
      return this.#db.close();
    }
  };
}
import { DB_PATH, CHUNK_SIZE, MAX_UPLOAD_BYTES, DEFAULT_QUOTA_BYTES, TRASH_RETENTION_DAYS } from "./config.js";
import { nowIso } from "./utils.js";

export const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");
db.exec("PRAGMA busy_timeout = 5000");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name  TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user',
  quota_bytes   INTEGER,
  disabled      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ip         TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS files (
  id             TEXT PRIMARY KEY,
  owner_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  mime           TEXT NOT NULL DEFAULT 'application/octet-stream',
  size           INTEGER NOT NULL,
  storage_key    TEXT NOT NULL,
  sha256         TEXT,
  kind           TEXT NOT NULL DEFAULT 'other',
  starred        INTEGER NOT NULL DEFAULT 0,
  download_count INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  deleted_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_files_owner ON files(owner_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_files_created ON files(created_at);

CREATE TABLE IF NOT EXISTS shares (
  id             TEXT PRIMARY KEY,
  file_id        TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  created_by     TEXT NOT NULL,
  password_hash  TEXT,
  password_enc   TEXT,
  expires_at     TEXT,
  max_downloads  INTEGER,
  download_count INTEGER NOT NULL DEFAULT 0,
  view_count     INTEGER NOT NULL DEFAULT 0,
  disabled       INTEGER NOT NULL DEFAULT 0,
  note           TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL,
  last_access_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_shares_file ON shares(file_id);

CREATE TABLE IF NOT EXISTS uploads (
  id           TEXT PRIMARY KEY,
  owner_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  mime         TEXT NOT NULL,
  size         INTEGER NOT NULL,
  chunk_size   INTEGER NOT NULL,
  total_chunks INTEGER NOT NULL,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_uploads_owner ON uploads(owner_id);

CREATE TABLE IF NOT EXISTS download_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id    TEXT NOT NULL,
  share_id   TEXT,
  kind       TEXT NOT NULL DEFAULT 'download',
  ip         TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_logs_file ON download_logs(file_id, created_at);
CREATE INDEX IF NOT EXISTS idx_logs_time ON download_logs(created_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT,
  action     TEXT NOT NULL,
  detail     TEXT,
  ip         TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(created_at);

CREATE TABLE IF NOT EXISTS api_tokens (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  prefix       TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  created_at   TEXT NOT NULL,
  last_used_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_tokens_user ON api_tokens(user_id);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

// ---------- 站点设置 ----------
const DEFAULT_SETTINGS = {
  site_name: "OmniShare",
  allow_registration: "0",
  invite_code: "",
  max_upload_bytes: String(MAX_UPLOAD_BYTES),
  default_quota_bytes: String(DEFAULT_QUOTA_BYTES),
  trash_retention_days: String(TRASH_RETENTION_DAYS),
  chunk_size: String(CHUNK_SIZE),
};

function seedSettings() {
  const stmt = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) stmt.run(k, v);
}
seedSettings();

export function getSetting(key, fallback = null) {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, String(value));
}

export function getAllSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const row of db.prepare("SELECT key, value FROM settings").all()) out[row.key] = row.value;
  return out;
}

export function intSetting(key, fallback) {
  const n = Number(getSetting(key));
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** 站点级上传上限与分块大小（管理员改设置后无需重启） */
export const siteLimits = () => ({
  maxUploadBytes: Math.max(1, intSetting("max_upload_bytes", MAX_UPLOAD_BYTES)),
  defaultQuotaBytes: Math.max(0, intSetting("default_quota_bytes", DEFAULT_QUOTA_BYTES)),
  chunkSize: Math.max(256 * 1024, intSetting("chunk_size", CHUNK_SIZE)),
  trashRetentionDays: Math.max(1, intSetting("trash_retention_days", TRASH_RETENTION_DAYS)),
});

export function audit(userId, action, detail = "", ip = "") {
  try {
    db.prepare("INSERT INTO audit_logs (user_id, action, detail, ip, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(userId || null, action, String(detail).slice(0, 500), String(ip || "").slice(0, 64), nowIso());
  } catch (e) {
    console.error("[audit] 写入失败:", e.message);
  }
}

export function userCount() {
  return db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
}

/** 用户已用空间：未进回收站的文件之和 */
export function usedBytesOf(userId) {
  return db.prepare("SELECT COALESCE(SUM(size), 0) AS s FROM files WHERE owner_id = ? AND deleted_at IS NULL").get(userId).s;
}

/** 用户的有效配额（字节）；0 表示不限制 */
export function quotaOf(userRow) {
  if (userRow.quota_bytes !== null && userRow.quota_bytes !== undefined) return Number(userRow.quota_bytes);
  return siteLimits().defaultQuotaBytes;
}

export function purgeExpiredSessions() {
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(nowIso());
}