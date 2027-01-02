// 数据层：默认 SQLite（Node 用内置 node:sqlite，Bun 回退 bun:sqlite，零原生依赖）；
// 设置 DATABASE_URL 后改用 PostgreSQL（Prisma Postgres 等），所有调用方统一 await
import { DB_PATH, DATABASE_URL, CHUNK_SIZE, MAX_UPLOAD_BYTES, DEFAULT_QUOTA_BYTES, TRASH_RETENTION_DAYS } from "./config.js";
import { nowIso } from "./utils.js";

// 去掉可能误粘进来的首尾引号
const PG_URL = DATABASE_URL.replace(/^["']|["']$/g, "").trim();
export const DB_KIND = PG_URL ? "postgres" : "sqlite";
export const isPostgres = DB_KIND === "postgres";

const SQLITE_SCHEMA = `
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
  deleted_at     TEXT,
  folder_id      TEXT
);
CREATE INDEX IF NOT EXISTS idx_files_owner ON files(owner_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_files_created ON files(created_at);

CREATE TABLE IF NOT EXISTS folders (
  id         TEXT PRIMARY KEY,
  owner_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  parent_id  TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_folders_owner ON folders(owner_id, deleted_at);

CREATE TABLE IF NOT EXISTS shares (
  id             TEXT PRIMARY KEY,
  file_id        TEXT REFERENCES files(id) ON DELETE CASCADE,
  folder_id      TEXT REFERENCES folders(id) ON DELETE CASCADE,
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
  updated_at   TEXT NOT NULL,
  folder_id    TEXT,
  storage_key  TEXT,
  s3_upload_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_uploads_owner ON uploads(owner_id);

-- S3 分块直传：每块上传成功后记录 ETag，合并 / 已收分块查询都看这张表
CREATE TABLE IF NOT EXISTS upload_parts (
  upload_id  TEXT NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
  idx        INTEGER NOT NULL,
  etag       TEXT NOT NULL,
  size       INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (upload_id, idx)
);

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
`;

const PG_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL,
  display_name  TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user',
  quota_bytes   BIGINT,
  disabled      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  last_login_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username));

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
  size           BIGINT NOT NULL,
  storage_key    TEXT NOT NULL,
  sha256         TEXT,
  kind           TEXT NOT NULL DEFAULT 'other',
  starred        INTEGER NOT NULL DEFAULT 0,
  download_count BIGINT NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  deleted_at     TEXT,
  folder_id      TEXT
);
CREATE INDEX IF NOT EXISTS idx_files_owner ON files(owner_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_files_created ON files(created_at);

CREATE TABLE IF NOT EXISTS folders (
  id         TEXT PRIMARY KEY,
  owner_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  parent_id  TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_folders_owner ON folders(owner_id, deleted_at);

CREATE TABLE IF NOT EXISTS shares (
  id             TEXT PRIMARY KEY,
  file_id        TEXT REFERENCES files(id) ON DELETE CASCADE,
  folder_id      TEXT REFERENCES folders(id) ON DELETE CASCADE,
  created_by     TEXT NOT NULL,
  password_hash  TEXT,
  password_enc   TEXT,
  expires_at     TEXT,
  max_downloads  BIGINT,
  download_count BIGINT NOT NULL DEFAULT 0,
  view_count     BIGINT NOT NULL DEFAULT 0,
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
  size         BIGINT NOT NULL,
  chunk_size   BIGINT NOT NULL,
  total_chunks INTEGER NOT NULL,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  folder_id    TEXT,
  storage_key  TEXT,
  s3_upload_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_uploads_owner ON uploads(owner_id);

CREATE TABLE IF NOT EXISTS upload_parts (
  upload_id  TEXT NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
  idx        INTEGER NOT NULL,
  etag       TEXT NOT NULL,
  size       BIGINT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (upload_id, idx)
);

CREATE TABLE IF NOT EXISTS download_logs (
  id         BIGSERIAL PRIMARY KEY,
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
  id         BIGSERIAL PRIMARY KEY,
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
`;

// 把 SQL 里的 ? 占位符依次换成 PostgreSQL 的 $1, $2, ...
function toPgSql(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

let sqlite = null;
let pool = null;

if (isPostgres) {
  if (/^prisma\+postgres:\/\//i.test(PG_URL)) {
    console.error("[db] DATABASE_URL 是 prisma+postgres:// 开头的 Prisma Accelerate 连接串，本程序需要使用标准 PostgreSQL 协议直连。");
    console.error("[db] 请在 Prisma Console → 你的 Prisma Postgres → Connect to your database 里复制 postgres:// 开头的 Pooled 或 Direct 连接串（带 ?sslmode=require）。");
    throw new Error("DATABASE_URL 格式不支持：需要 postgres:// 开头的标准 PostgreSQL 连接串");
  }
  const pgMod = await import("pg");
  const pg = pgMod.default ?? pgMod;
  // int8 / numeric 默认返回字符串，统一转成数字（COUNT、SUM 等）
  pg.types.setTypeParser(20, (v) => Number(v));
  pg.types.setTypeParser(1700, (v) => Number(v));
  pool = new pg.Pool({
    connectionString: PG_URL,
    max: Number(process.env.PG_POOL_MAX) || 5,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 15_000,
  });
  pool.on("error", (e) => console.error("[db] PostgreSQL 连接池错误:", e.message));
  await pool.query(PG_SCHEMA);
  // 旧库升级：补上文件夹相关字段（新库在 CREATE TABLE 里已包含）
  await pool.query("ALTER TABLE files ADD COLUMN IF NOT EXISTS folder_id TEXT");
  await pool.query("ALTER TABLE uploads ADD COLUMN IF NOT EXISTS folder_id TEXT");
  await pool.query("ALTER TABLE uploads ADD COLUMN IF NOT EXISTS storage_key TEXT");
  await pool.query("ALTER TABLE uploads ADD COLUMN IF NOT EXISTS s3_upload_id TEXT");
  await pool.query("ALTER TABLE shares ALTER COLUMN file_id DROP NOT NULL");
  await pool.query("ALTER TABLE shares ADD COLUMN IF NOT EXISTS folder_id TEXT");
  await pool.query("CREATE INDEX IF NOT EXISTS idx_shares_folder ON shares(folder_id)");
  try { await pool.query("CREATE INDEX IF NOT EXISTS idx_files_folder ON files(owner_id, folder_id)"); } catch {}
  console.log("[db] 使用 PostgreSQL 数据库");
} else {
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
  sqlite = new DatabaseSync(DB_PATH);
  sqlite.exec("PRAGMA journal_mode = WAL");
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec("PRAGMA busy_timeout = 5000");
  sqlite.exec(SQLITE_SCHEMA);
  // 旧库升级：补上文件夹相关字段
  const colsOf = (t) => sqlite.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
  if (!colsOf("files").includes("folder_id")) sqlite.exec("ALTER TABLE files ADD COLUMN folder_id TEXT");
  if (!colsOf("uploads").includes("folder_id")) sqlite.exec("ALTER TABLE uploads ADD COLUMN folder_id TEXT");
  if (!colsOf("uploads").includes("storage_key")) sqlite.exec("ALTER TABLE uploads ADD COLUMN storage_key TEXT");
  if (!colsOf("uploads").includes("s3_upload_id")) sqlite.exec("ALTER TABLE uploads ADD COLUMN s3_upload_id TEXT");
  // 旧库升级：shares.file_id 允许为空并新增 folder_id（SQLite 需重建表才能去掉 NOT NULL）
  const shareCols = sqlite.prepare("PRAGMA table_info(shares)").all();
  const shareFileCol = shareCols.find((c) => c.name === "file_id");
  const hasFolderCol = shareCols.some((c) => c.name === "folder_id");
  if (!hasFolderCol || (shareFileCol && shareFileCol.notnull)) {
    sqlite.exec("PRAGMA foreign_keys = OFF");
    sqlite.exec("BEGIN");
    try {
      sqlite.exec("DROP TABLE IF EXISTS shares_new");
      sqlite.exec(`CREATE TABLE shares_new (
        id             TEXT PRIMARY KEY,
        file_id        TEXT REFERENCES files(id) ON DELETE CASCADE,
        folder_id      TEXT REFERENCES folders(id) ON DELETE CASCADE,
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
      )`);
      sqlite.exec(`INSERT INTO shares_new (id, file_id, folder_id, created_by, password_hash, password_enc, expires_at, max_downloads, download_count, view_count, disabled, note, created_at, last_access_at)
        SELECT id, file_id, ${hasFolderCol ? "folder_id" : "NULL"}, created_by, password_hash, password_enc, expires_at, max_downloads, download_count, view_count, disabled, note, created_at, last_access_at FROM shares`);
      sqlite.exec("DROP TABLE shares");
      sqlite.exec("ALTER TABLE shares_new RENAME TO shares");
      sqlite.exec("CREATE INDEX IF NOT EXISTS idx_shares_file ON shares(file_id)");
      sqlite.exec("CREATE INDEX IF NOT EXISTS idx_shares_folder ON shares(folder_id)");
      sqlite.exec("COMMIT");
    } catch (e) {
      sqlite.exec("ROLLBACK");
      sqlite.exec("PRAGMA foreign_keys = ON");
      throw e;
    }
    sqlite.exec("PRAGMA foreign_keys = ON");
  }
  sqlite.exec("CREATE INDEX IF NOT EXISTS idx_shares_folder ON shares(folder_id)");
  sqlite.exec("CREATE INDEX IF NOT EXISTS idx_files_folder ON files(owner_id, folder_id)");
}

// 统一接口：本地 SQLite 同步返回，PostgreSQL 返回 Promise；调用方一律 await
export const db = isPostgres
  ? {
      prepare(sql) {
        const text = toPgSql(sql);
        return {
          async get(...params) {
            const r = await pool.query(text, params);
            return r.rows[0];
          },
          async all(...params) {
            const r = await pool.query(text, params);
            return r.rows;
          },
          async run(...params) {
            const r = await pool.query(text, params);
            return { changes: r.rowCount };
          },
        };
      },
      async exec(sql) {
        await pool.query(sql);
      },
    }
  : sqlite;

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

async function seedSettings() {
  const stmt = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING");
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) await stmt.run(k, v);
}
await seedSettings();

export async function getSetting(key, fallback = null) {
  const row = await db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? row.value : fallback;
}

export async function setSetting(key, value) {
  await db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, String(value));
}

export async function getAllSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const row of await db.prepare("SELECT key, value FROM settings").all()) out[row.key] = row.value;
  return out;
}

export async function intSetting(key, fallback) {
  const n = Number(await getSetting(key));
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** 站点级上传上限与分块大小（管理员改设置后无需重启） */
export async function siteLimits() {
  return {
    maxUploadBytes: Math.max(1, await intSetting("max_upload_bytes", MAX_UPLOAD_BYTES)),
    defaultQuotaBytes: Math.max(0, await intSetting("default_quota_bytes", DEFAULT_QUOTA_BYTES)),
    chunkSize: Math.max(256 * 1024, await intSetting("chunk_size", CHUNK_SIZE)),
    trashRetentionDays: Math.max(1, await intSetting("trash_retention_days", TRASH_RETENTION_DAYS)),
  };
}

export async function audit(userId, action, detail = "", ip = "") {
  try {
    await db.prepare("INSERT INTO audit_logs (user_id, action, detail, ip, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(userId || null, action, String(detail).slice(0, 500), String(ip || "").slice(0, 64), nowIso());
  } catch (e) {
    console.error("[audit] 写入失败:", e.message);
  }
}

export async function userCount() {
  return (await db.prepare("SELECT COUNT(*) AS c FROM users").get()).c;
}

/** 用户已用空间：未进回收站的文件之和 */
export async function usedBytesOf(userId) {
  return (await db.prepare("SELECT COALESCE(SUM(size), 0) AS s FROM files WHERE owner_id = ? AND deleted_at IS NULL").get(userId)).s;
}

/** 用户的有效配额（字节）；0 表示不限制 */
export async function quotaOf(userRow) {
  if (userRow.quota_bytes !== null && userRow.quota_bytes !== undefined) return Number(userRow.quota_bytes);
  return (await siteLimits()).defaultQuotaBytes;
}

export async function purgeExpiredSessions() {
  await db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(nowIso());
}

export async function closeDb() {
  if (isPostgres && pool) await pool.end();
  else if (sqlite) sqlite.close();
}