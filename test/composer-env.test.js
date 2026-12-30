// Prisma Compute 平台自动注入变量（COMPOSER_*）识别测试：
// 在子进程里带不同的环境变量导入 server/config.js，检查是否自动采用 / 手动变量是否优先
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readConfig(extraEnv) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) {
    if (/^(COMPOSER_|DATABASE_URL|S3_|PORT$|DATA_DIR$|TRUST_PROXY|COOKIE_SECURE)/.test(k)) delete env[k];
  }
  Object.assign(env, extraEnv);
  const code = `const m = await import("./server/config.js"); console.log("__CFG__" + JSON.stringify({
    PORT: m.PORT, DATA_DIR: m.DATA_DIR, DATABASE_URL: m.DATABASE_URL,
    S3_ENDPOINT: m.S3_ENDPOINT, S3_BUCKET: m.S3_BUCKET, S3_ACCESS_KEY_ID: m.S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY: m.S3_SECRET_ACCESS_KEY,
    S3_REGION: m.S3_REGION, S3_FORCE_PATH_STYLE: m.S3_FORCE_PATH_STYLE, USE_S3: m.USE_S3,
    TRUST_PROXY: m.TRUST_PROXY, COOKIE_SECURE: m.COOKIE_SECURE
  }));`;
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", code], { cwd: root, env, encoding: "utf8" });
  const line = out.split("\n").find((l) => l.startsWith("__CFG__"));
  assert.ok(line, "子进程没有输出配置: " + out);
  return JSON.parse(line.slice("__CFG__".length));
}

const COMPOSER_ENV = {
  COMPOSER_YUNPAN_WEB_DB_URL: "postgres://u:p@db.example:5432/postgres?sslmode=require",
  COMPOSER_YUNPAN_WEB_STORE_URL: "https://t3.storage.dev",
  COMPOSER_YUNPAN_WEB_STORE_BUCKET: "user-testbucket",
  COMPOSER_YUNPAN_WEB_STORE_ACCESSKEYID: "tid_test",
  COMPOSER_YUNPAN_WEB_STORE_SECRETACCESSKEY: "tsec_test",
  COMPOSER_YUNPAN_WEB_PORT: "3456",
  COMPOSER_YUNPAN_WEB_ORIGIN: "https://demo.sin.prisma.build",
};

test("检测到 COMPOSER_* 平台变量时自动采用（零配置）", () => {
  const c = readConfig(COMPOSER_ENV);
  assert.equal(c.PORT, 3456);
  assert.equal(c.DATABASE_URL, COMPOSER_ENV.COMPOSER_YUNPAN_WEB_DB_URL);
  assert.equal(c.S3_ENDPOINT, "https://t3.storage.dev");
  assert.equal(c.S3_BUCKET, "user-testbucket");
  assert.equal(c.S3_ACCESS_KEY_ID, "tid_test");
  assert.equal(c.S3_SECRET_ACCESS_KEY, "tsec_test");
  assert.equal(c.S3_REGION, "auto");
  assert.equal(c.S3_FORCE_PATH_STYLE, false);
  assert.equal(c.USE_S3, true);
  // 平台没有持久磁盘 → 数据目录落到系统临时目录；默认信任反代、Cookie 走 HTTPS
  assert.equal(c.DATA_DIR, path.join(os.tmpdir(), "omnishare"));
  assert.equal(c.TRUST_PROXY, true);
  assert.equal(c.COOKIE_SECURE, true);
});

test("手动设置的标准变量优先于 COMPOSER_*；不带平台变量时保持原默认值", () => {
  const manual = readConfig({
    ...COMPOSER_ENV,
    PORT: "8080",
    DATA_DIR: "/tmp/custom-omnishare",
    DATABASE_URL: "postgres://manual",
    S3_ENDPOINT: "https://manual.example",
    S3_BUCKET: "manual-bucket",
    S3_ACCESS_KEY_ID: "manual-id",
    S3_SECRET_ACCESS_KEY: "manual-secret",
    TRUST_PROXY: "0",
    COOKIE_SECURE: "0",
  });
  assert.equal(manual.PORT, 8080);
  assert.equal(manual.DATA_DIR, "/tmp/custom-omnishare");
  assert.equal(manual.DATABASE_URL, "postgres://manual");
  assert.equal(manual.S3_ENDPOINT, "https://manual.example");
  assert.equal(manual.S3_BUCKET, "manual-bucket");
  assert.equal(manual.TRUST_PROXY, false);
  assert.equal(manual.COOKIE_SECURE, false);

  // 普通自托管（没有任何 COMPOSER_* 变量）：默认值不变
  const plain = readConfig({});
  assert.equal(plain.PORT, 3000);
  assert.equal(plain.DATABASE_URL, "");
  assert.equal(plain.USE_S3, false);
  assert.equal(plain.TRUST_PROXY, false);
  assert.equal(plain.COOKIE_SECURE, false);
  assert.equal(plain.DATA_DIR, path.join(root, "data"));
});

function requireOsTmp() {
  return process.env.TMPDIR && process.platform !== "win32" ? process.env.TMPDIR.replace(/\/+$/, "") : "/tmp";
}