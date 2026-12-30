// OmniShare 冒烟测试：在临时数据目录启动一个真实服务实例，走完核心 API 全流程
// 运行：npm test   （需要 Node >= 22.5，内置 node:sqlite）
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "omnishare-test-"));
process.env.DATA_DIR = dataDir;
process.env.PORT = "0";
process.env.HOST = "127.0.0.1";
process.env.CHUNK_SIZE_MB = "0.25"; // 256KB 分块，方便测试多块上传
process.env.MAX_UPLOAD_MB = "16";
process.env.DEFAULT_QUOTA_MB = "64";

// 可选：TEST_DATABASE_URL=postgres://... 时改跑 PostgreSQL（见 test/pg-helper.js）
const { useTestDatabase } = await import("./pg-helper.js");
await useTestDatabase();

const { default: app } = await import("../server/index.js");

let server;
let base;
const state = {};

// 带 Cookie 罐的简易客户端
function makeClient() {
  let cookies = new Map();
  const client = async (method, url, body, headers = {}) => {
    const h = { ...headers };
    if (cookies.size) h.cookie = Array.from(cookies.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
    let payload = body;
    const isRaw = body instanceof Uint8Array || typeof body === "string" || body instanceof URLSearchParams;
    if (body !== undefined && body !== null && !isRaw) { h["content-type"] = "application/json"; payload = JSON.stringify(body); }
    const res = await fetch(base + url, { method, headers: h, body: payload === undefined ? undefined : payload, redirect: "manual" });
    const sc = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    for (const line of sc) {
      const [pair, ...attrs] = line.split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq).trim(), val = pair.slice(eq + 1).trim();
      const expired = attrs.some((a) => /max-age=0\b/i.test(a.trim())) || val === "";
      if (expired) cookies.delete(name); else cookies.set(name, val);
    }
    return res;
  };
  client.cookies = cookies;
  client.json = async (method, url, body, headers) => {
    const res = await client(method, url, body, headers);
    let data = null;
    try { data = await res.json(); } catch {}
    return { status: res.status, data, res };
  };
  return client;
}

function sha256(buf) { return crypto.createHash("sha256").update(buf).digest("hex"); }

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
  state.admin = makeClient();
  state.anon = makeClient();
});

after(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("健康检查与站点初始化状态", async () => {
  const health = await state.anon.json("GET", "/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  const me = await state.anon.json("GET", "/api/auth/me");
  assert.equal(me.data.setupRequired, true);
  assert.equal(me.data.user, null);
});

test("初始化管理员账号", async () => {
  const r = await state.admin.json("POST", "/api/auth/setup", { username: "admin", password: "admin123", displayName: "站长", siteName: "OmniShare 测试站" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.user.username, "admin");
  assert.equal(r.data.user.role, "admin");
  assert.equal(r.data.site.name, "OmniShare 测试站");
  state.adminId = r.data.user.id;

  const me = await state.admin.json("GET", "/api/auth/me");
  assert.ok(!me.data.setupRequired, "初始化后不应再返回 setupRequired");
  assert.equal(me.data.user.id, state.adminId);

  // 已初始化后不能再次 setup
  const again = await state.anon.json("POST", "/api/auth/setup", { username: "hacker", password: "hacker123" });
  assert.equal(again.status, 403);
});

test("分块上传（600KB → 3 块）与合并校验", async () => {
  const buf = crypto.randomBytes(600 * 1024);
  state.bigBuf = buf;
  const init = await state.admin.json("POST", "/api/uploads", { name: "big.txt", size: buf.length, mime: "text/plain" });
  assert.equal(init.status, 201, JSON.stringify(init.data));
  const up = init.data.upload;
  assert.equal(up.chunkSize, 262144);
  assert.equal(up.totalChunks, 3);
  assert.deepEqual(up.received, []);
  state.uploadId = up.id;

  const put = (idx) => {
    const start = idx * up.chunkSize, end = Math.min(buf.length, start + up.chunkSize);
    return state.admin("PUT", `/api/uploads/${up.id}/chunks/${idx}`, buf.subarray(start, end), { "content-type": "application/octet-stream" });
  };
  // 乱序上传，验证断点续传
  assert.equal((await put(2)).status, 200);
  assert.equal((await put(0)).status, 200);
  let info = await state.admin.json("GET", `/api/uploads/${up.id}`);
  assert.deepEqual(info.data.upload.received, [0, 2]);
  // 缺块时合并应 409 并返回缺少的块
  const early = await state.admin.json("POST", `/api/uploads/${up.id}/complete`);
  assert.equal(early.status, 409);
  assert.deepEqual(early.data.missing, [1]);
  // 直接重试同一块也没问题（幂等）
  assert.equal((await put(0)).status, 200);
  assert.equal((await put(1)).status, 200);

  const done = await state.admin.json("POST", `/api/uploads/${up.id}/complete`);
  assert.equal(done.status, 201, JSON.stringify(done.data));
  assert.equal(done.data.file.name, "big.txt");
  assert.equal(done.data.file.size, buf.length);
  assert.equal(done.data.file.sha256, sha256(buf));
  state.bigFileId = done.data.file.id;

  // 已完成的上传任务不应再出现在未完成列表
  const pending = await state.admin.json("GET", "/api/uploads");
  assert.equal(pending.data.items.some((u) => u.id === up.id), false);
});

test("Range 请求、下载计数与直链", async () => {
  const r = await state.admin("GET", `/api/files/${state.bigFileId}/raw`, undefined, { range: "bytes=0-4" });
  assert.equal(r.status, 206);
  assert.equal(r.headers.get("content-range"), `bytes 0-4/${state.bigBuf.length}`);
  const part = new Uint8Array(await r.arrayBuffer());
  assert.deepEqual(Buffer.from(part), state.bigBuf.subarray(0, 5));

  const dl = await state.admin("GET", `/api/files/${state.bigFileId}/download`);
  assert.equal(dl.status, 200);
  assert.match(dl.headers.get("content-disposition"), /attachment/);
  const all = new Uint8Array(await dl.arrayBuffer());
  assert.equal(all.length, state.bigBuf.length);

  const detail = await state.admin.json("GET", `/api/files/${state.bigFileId}`);
  assert.equal(detail.data.file.downloadCount, 1);
});

test("快速分享链接与公开分享页", async () => {
  const q = await state.admin.json("POST", `/api/files/${state.bigFileId}/quick-link`);
  assert.equal(q.status, 201);
  assert.equal(q.data.created, true);
  const share = q.data.share;
  assert.match(share.url, /\/f\/[a-z0-9]{10}$/);
  state.quickShare = share;

  // 再次调用应复用同一条链接
  const q2 = await state.admin.json("POST", `/api/files/${state.bigFileId}/quick-link`);
  assert.equal(q2.data.created, false);
  assert.equal(q2.data.share.id, share.id);

  const page = await state.anon("GET", `/f/${share.id}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /big\.txt/);
  assert.match(html, /OmniShare/);

  const dl = await state.anon("GET", `/f/${share.id}?dl=1`);
  assert.equal(dl.status, 200);
  assert.match(dl.headers.get("content-disposition"), /attachment/);
  assert.equal((await dl.arrayBuffer()).byteLength, state.bigBuf.length);

  // 单条分享没有 GET 接口，应为 JSON 404 而不是崩溃
  const noGet = await state.admin.json("GET", `/api/shares/${share.id}`);
  assert.equal(noGet.status, 404);
  assert.ok(noGet.data.error);
  const list = await state.admin.json("GET", "/api/shares");
  const row = list.data.shares.find((s) => s.id === share.id);
  assert.equal(row.viewCount, 1);
  assert.equal(row.downloadCount, 1);
  assert.equal(row.status, "active");
  assert.equal(row.file.name, "big.txt");
});

test("带密码、有效期与下载次数上限的分享链接", async () => {
  const created = await state.admin.json("POST", `/api/files/${state.bigFileId}/shares`, { password: "s3cret", expiresInDays: 7, maxDownloads: 1, note: "给设计组" });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const sh = created.data.share;
  assert.equal(sh.hasPassword, true);
  assert.ok(sh.expiresAt);
  assert.equal(sh.maxDownloads, 1);
  assert.equal(sh.note, "给设计组");
  assert.equal(sh.status, "active");
  assert.equal(JSON.stringify(sh).includes("s3cret"), false, "分享对象不应泄露明文密码");

  // 未解锁访问：401 + 密码页
  const locked = await state.anon("GET", `/f/${sh.id}`);
  assert.equal(locked.status, 401);
  assert.match(await locked.text(), /密码/);

  // 错误密码
  const bad = await state.anon("POST", `/f/${sh.id}/unlock`, new URLSearchParams({ password: "wrong", next: "" }), { "content-type": "application/x-www-form-urlencoded" });
  assert.notEqual(bad.status, 302);

  // 正确密码 → 302 + 解锁 Cookie
  const unlock = await state.anon("POST", `/f/${sh.id}/unlock`, new URLSearchParams({ password: "s3cret", next: "dl" }), { "content-type": "application/x-www-form-urlencoded" });
  assert.equal(unlock.status, 302);
  assert.ok(state.anon.cookies.has(`osu_${sh.id}`), "应下发解锁 Cookie");

  // 解锁后可查看页面
  const pageOk = await state.anon("GET", `/f/${sh.id}`);
  assert.equal(pageOk.status, 200);
  assert.match(await pageOk.text(), /big\.txt/);

  // 下载一次后次数耗尽
  const d1 = await state.anon("GET", `/f/${sh.id}/download`);
  assert.equal(d1.status, 200);
  assert.equal((await d1.arrayBuffer()).byteLength, state.bigBuf.length);
  const d2 = await state.anon("GET", `/f/${sh.id}/download`);
  assert.equal(d2.status, 410);

  const list = await state.admin.json("GET", `/api/files/${state.bigFileId}/shares`);
  const row = list.data.shares.find((s) => s.id === sh.id);
  assert.equal(row.status, "exhausted");
  assert.equal(row.downloadCount, 1);

  // 所有者可以查看密码原文
  const reveal = await state.admin.json("POST", `/api/shares/${sh.id}/reveal`);
  assert.equal(reveal.data.password, "s3cret");

  // 提高上限后恢复为 active，再停用 → 410；重新启用 → 200
  const up = await state.admin.json("PATCH", `/api/shares/${sh.id}`, { maxDownloads: 5 });
  assert.equal(up.data.share.status, "active");
  const dis = await state.admin.json("PATCH", `/api/shares/${sh.id}`, { disabled: true });
  assert.equal(dis.data.share.status, "disabled");
  const blocked = await state.anon("GET", `/f/${sh.id}`);
  assert.equal(blocked.status, 410);
  const en = await state.admin.json("PATCH", `/api/shares/${sh.id}`, { disabled: false, password: "" });
  assert.equal(en.data.share.status, "active");
  assert.equal(en.data.share.hasPassword, false);
  const noPw = await state.anon("GET", `/f/${sh.id}`);
  assert.equal(noPw.status, 200);

  // 删除链接
  const del = await state.admin.json("DELETE", `/api/shares/${sh.id}`);
  assert.equal(del.status, 200);
  const gone = await state.anon("GET", `/f/${sh.id}`);
  assert.equal(gone.status, 404);
  state.pwShareId = sh.id;
});

test("文件列表、筛选、排序、收藏与搜索", async () => {
  // 再上传一个带中文名的小文件
  const content = Buffer.from("你好，OmniShare！\n第二行内容。\n");
  const init = await state.admin.json("POST", "/api/uploads", { name: "会议纪要 2026.md", size: content.length, mime: "text/markdown" });
  assert.equal(init.status, 201);
  const up = init.data.upload;
  const putRes = await state.admin("PUT", `/api/uploads/${up.id}/chunks/0`, content, { "content-type": "application/octet-stream" });
  assert.equal(putRes.status, 200);
  const complete = await state.admin.json("POST", `/api/uploads/${up.id}/complete`);
  assert.equal(complete.status, 201);
  assert.equal(complete.data.file.previewKind, "markdown");
  assert.equal(complete.data.file.kind, "doc");
  state.mdFileId = complete.data.file.id;

  // 收藏
  const star = await state.admin.json("PATCH", `/api/files/${state.mdFileId}`, { starred: true });
  assert.equal(star.data.file.starred, true);
  const starred = await state.admin.json("GET", "/api/files?view=starred");
  assert.equal(starred.data.total, 1);
  assert.equal(starred.data.items[0].id, state.mdFileId);

  // 搜索（中文）
  const search = await state.admin.json("GET", "/api/files?q=" + encodeURIComponent("会议"));
  assert.equal(search.data.total, 1);
  assert.equal(search.data.items[0].name, "会议纪要 2026.md");

  // 类型筛选
  const onlyDoc = await state.admin.json("GET", "/api/files?kind=doc");
  assert.equal(onlyDoc.data.items.every((f) => f.kind === "doc"), true);
  assert.ok(onlyDoc.data.items.some((f) => f.id === state.mdFileId));

  // 重命名
  const ren = await state.admin.json("PATCH", `/api/files/${state.mdFileId}`, { name: "会议纪要-最终版.md" });
  assert.equal(ren.data.file.name, "会议纪要-最终版.md");

  // 统计
  const stats = await state.admin.json("GET", "/api/stats");
  assert.equal(stats.status, 200);
  assert.equal(stats.data.files, 2);
  assert.equal(stats.data.storageBytes, state.bigBuf.length + content.length);
  assert.equal(stats.data.kinds.find((k) => k.kind === "doc").count, 1);
  assert.equal(stats.data.trend.length, 14);
});

test("回收站：软删除、恢复、批量与彻底删除", async () => {
  const del = await state.admin.json("DELETE", `/api/files/${state.mdFileId}`);
  assert.equal(del.status, 200);
  const trash = await state.admin.json("GET", "/api/files?view=trash");
  assert.equal(trash.data.total, 1);
  assert.equal(trash.data.items[0].id, state.mdFileId);
  // 回收站中的文件不能分享
  const badShare = await state.admin.json("POST", `/api/files/${state.mdFileId}/shares`, {});
  assert.equal(badShare.status, 400);
  // 回收站中的文件不出现在默认列表
  const normal = await state.admin.json("GET", "/api/files");
  assert.equal(normal.data.items.some((f) => f.id === state.mdFileId), false);

  // 恢复
  const restore = await state.admin.json("POST", `/api/files/${state.mdFileId}/restore`);
  assert.equal(restore.status, 200);
  const back = await state.admin.json("GET", "/api/files");
  assert.equal(back.data.items.some((f) => f.id === state.mdFileId), true);

  // 批量打包 ZIP
  const zip = await state.admin("POST", "/api/files/zip", { ids: [state.mdFileId, state.bigFileId] });
  assert.equal(zip.status, 200);
  assert.match(zip.headers.get("content-type"), /zip/);
  const zipBuf = Buffer.from(await zip.arrayBuffer());
  assert.equal(zipBuf.subarray(0, 2).toString(), "PK");

  // 打包下载票据：POST 换票据 → 原生 GET 流式下载（浏览器下载管理器接管）
  const tk = await state.admin.json("POST", "/api/files/zip-ticket", { ids: [state.mdFileId, state.bigFileId] });
  assert.equal(tk.status, 201, JSON.stringify(tk.data));
  assert.ok(tk.data.ticket && tk.data.url.includes("ticket="));
  const zipByGet = await state.admin("GET", tk.data.url);
  assert.equal(zipByGet.status, 200);
  assert.match(zipByGet.headers.get("content-type"), /zip/);
  assert.match(zipByGet.headers.get("content-disposition"), /attachment/);
  const zipBuf2 = Buffer.from(await zipByGet.arrayBuffer());
  assert.equal(zipBuf2.subarray(0, 2).toString(), "PK");
  assert.ok(zipBuf2.length > 1000);
  // 未登录不能使用票据；伪造票据 404
  const tkAnon = await state.anon("GET", tk.data.url);
  assert.equal(tkAnon.status, 401);
  const tkBad = await state.admin.json("GET", "/api/files/zip?ticket=deadbeef");
  assert.equal(tkBad.status, 404);
  // 票据参数缺失
  const tkNone = await state.admin.json("GET", "/api/files/zip");
  assert.equal(tkNone.status, 404);

  // 批量移入回收站 → 批量彻底删除
  const batchTrash = await state.admin.json("POST", "/api/files/batch", { action: "trash", ids: [state.mdFileId] });
  assert.equal(batchTrash.status, 200);
  const perm = await state.admin.json("DELETE", `/api/files/${state.mdFileId}/permanent`);
  assert.equal(perm.status, 200);
  const gone = await state.admin.json("GET", `/api/files/${state.mdFileId}`);
  assert.equal(gone.status, 404);

  // 清空回收站（先把 big 也删了再清空）
  await state.admin.json("POST", "/api/files/batch", { action: "trash", ids: [state.bigFileId] });
  const empty = await state.admin.json("DELETE", "/api/files/trash");
  assert.equal(empty.status, 200);
  assert.equal(empty.data.removed, 1);
  const all = await state.admin.json("GET", "/api/files?view=trash");
  assert.equal(all.data.total, 0);
});

test("普通用户、配额限制与权限隔离", async () => {
  const created = await state.admin.json("POST", "/api/admin/users", { username: "bob", password: "bob12345", displayName: "Bob", role: "user", quotaBytes: 1024 * 1024 });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  state.bobId = created.data.user.id;
  assert.equal(created.data.user.quotaBytes, 1024 * 1024);

  const bob = makeClient();
  state.bob = bob;
  const login = await bob.json("POST", "/api/auth/login", { username: "bob", password: "bob12345" });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.username, "bob");

  // 普通用户不能访问管理接口
  const forbidden = await bob.json("GET", "/api/admin/users");
  assert.equal(forbidden.status, 403);
  const forbidden2 = await bob.json("PUT", "/api/admin/settings", { siteName: "hacked" });
  assert.equal(forbidden2.status, 403);

  // 看不到管理员的文件
  const list = await bob.json("GET", "/api/files");
  assert.equal(list.data.total, 0);
  const steal = await bob.json("GET", `/api/files/${state.bigFileId}`);
  assert.equal(steal.status, 404);

  // 超出配额（1MB 配额，上传 2MB）
  const tooBig = await bob.json("POST", "/api/uploads", { name: "huge.bin", size: 2 * 1024 * 1024 });
  assert.equal(tooBig.status, 413);
  assert.match(tooBig.data.error, /空间不足|不能超过/);

  // 在配额内的上传
  const okBuf = Buffer.from("bob 的小文件内容");
  const init = await bob.json("POST", "/api/uploads", { name: "bob.txt", size: okBuf.length });
  assert.equal(init.status, 201);
  const up = init.data.upload;
  const putRes = await bob("PUT", `/api/uploads/${up.id}/chunks/0`, okBuf, { "content-type": "application/octet-stream" });
  assert.equal(putRes.status, 200);
  const fin = await bob.json("POST", `/api/uploads/${up.id}/complete`);
  assert.equal(fin.status, 201);
  state.bobFileId = fin.data.file.id;

  // bob 上传后配额占用变化
  const me = await bob.json("GET", "/api/auth/me");
  assert.equal(me.data.user.usedBytes, okBuf.length);

  // 管理员可以看到所有用户与概览
  const users = await state.admin.json("GET", "/api/admin/users");
  assert.equal(users.data.users.length, 2);
  const overview = await state.admin.json("GET", "/api/admin/overview");
  assert.equal(overview.status, 200);
  assert.equal(overview.data.totals.users, 2);
  assert.ok(overview.data.totals.files >= 1);
  const audit = await state.admin.json("GET", "/api/admin/audit?page=1");
  assert.equal(audit.status, 200);
  assert.ok(audit.data.items.length > 0);
});

test("站点设置、开放注册与邀请码", async () => {
  const put = await state.admin.json("PUT", "/api/admin/settings", { siteName: "OmniShare 新名字", allowRegistration: true, inviteCode: "JOIN-2026", trashRetentionDays: 14 });
  assert.equal(put.status, 200);

  const anonMe = await state.anon.json("GET", "/api/auth/me");
  assert.equal(anonMe.data.site.name, "OmniShare 新名字");
  assert.equal(anonMe.data.site.allowRegistration, true);
  assert.equal(anonMe.data.site.inviteRequired, true);
  assert.equal(anonMe.data.site.trashRetentionDays, 14);

  const s = await state.admin.json("GET", "/api/admin/settings");
  assert.equal(s.data.settings.inviteCode, "JOIN-2026");
  assert.equal(s.data.settings.chunkSize, 262144);

  // 没有邀请码注册失败
  const c1 = makeClient();
  const noInvite = await c1.json("POST", "/api/auth/register", { username: "carol", password: "carol12345" });
  assert.equal(noInvite.status, 403);
  assert.match(noInvite.data.error, /邀请码/);

  // 错误邀请码失败
  const wrongInvite = await c1.json("POST", "/api/auth/register", { username: "carol", password: "carol12345", inviteCode: "NOPE" });
  assert.equal(wrongInvite.status, 403);

  // 正确邀请码注册成功，默认配额 64MB
  const reg = await c1.json("POST", "/api/auth/register", { username: "carol", password: "carol12345", displayName: "Carol", inviteCode: "JOIN-2026" });
  assert.equal(reg.status, 200, JSON.stringify(reg.data));
  assert.equal(reg.data.user.role, "user");
  assert.equal(reg.data.user.quotaBytes, 64 * 1024 * 1024);
  assert.equal(reg.data.user.quotaIsDefault, true);
  state.carol = c1;

  // 关闭注册后注册失败
  await state.admin.json("PUT", "/api/admin/settings", { allowRegistration: false, inviteCode: "" });
  const c2 = makeClient();
  const closed = await c2.json("POST", "/api/auth/register", { username: "dave", password: "dave12345" });
  assert.equal(closed.status, 403);
});

test("修改密码与资料、停用账号", async () => {
  const carol = state.carol;
  // 在「另一台设备」上再登录一份 carol，用于验证改密后其它会话失效
  const carol2 = makeClient();
  const second = await carol2.json("POST", "/api/auth/login", { username: "carol", password: "carol12345" });
  assert.equal(second.status, 200);
  // 错误旧密码
  const bad = await carol.json("POST", "/api/auth/password", { current: "wrongpass", next: "newpass123" });
  assert.equal(bad.status, 400);
  const ok = await carol.json("POST", "/api/auth/password", { current: "carol12345", next: "newpass123" });
  assert.equal(ok.status, 200);
  // 其它设备上的旧会话已失效，当前会话保留
  const other = await carol2.json("GET", "/api/auth/me");
  assert.equal(other.data.user, null);
  const after = await carol.json("GET", "/api/auth/me");
  assert.equal(after.data.user.username, "carol");
  // 旧密码无法登录，新密码可以
  const c0 = makeClient();
  const oldLogin = await c0.json("POST", "/api/auth/login", { username: "carol", password: "carol12345" });
  assert.equal(oldLogin.status, 401);
  const relogin = await c0.json("POST", "/api/auth/login", { username: "carol", password: "newpass123" });
  assert.equal(relogin.status, 200);

  const profile = await carol.json("PATCH", "/api/auth/profile", { displayName: "Carol 新版" });
  assert.equal(profile.data.user.displayName, "Carol 新版");

  // 管理员停用账号 → 无法登录
  const dis = await state.admin.json("PATCH", `/api/admin/users/${relogin.data.user.id}`, { disabled: true });
  assert.equal(dis.status, 200);
  assert.equal(dis.data.user.disabled, true);
  const c3 = makeClient();
  const blocked = await c3.json("POST", "/api/auth/login", { username: "carol", password: "newpass123" });
  assert.equal(blocked.status, 403);
  // 重新启用
  const en = await state.admin.json("PATCH", `/api/admin/users/${relogin.data.user.id}`, { disabled: false });
  assert.equal(en.data.user.disabled, false);

  // 管理员不能删除自己
  const selfDel = await state.admin.json("DELETE", `/api/admin/users/${state.adminId}`);
  assert.equal(selfDel.status, 400);
});

test("API 令牌与开放 v1 接口", async () => {
  const created = await state.admin.json("POST", "/api/tokens", { name: "CI 脚本" });
  assert.equal(created.status, 201);
  assert.match(created.data.token, /^os_/);
  state.token = created.data.token;
  state.tokenId = created.data.id;

  const auth = { authorization: `Bearer ${state.token}` };
  const raw = makeClient(); // 不带 Cookie，只带 Bearer
  const me = await raw.json("GET", "/api/v1/me", undefined, auth);
  assert.equal(me.status, 200);
  assert.equal(me.data.user.username, "admin");

  // 令牌访问受限接口应被拒绝
  const adminDenied = await raw.json("GET", "/api/admin/users", undefined, auth);
  assert.equal(adminDenied.status, 401);

  // 流式上传 + 顺手创建分享
  const payload = Buffer.from("来自 curl 的文件内容 " + Date.now());
  const up = await raw.json("POST", "/api/v1/upload?name=" + encodeURIComponent("api-上传.txt") + "&share=1", payload, { ...auth, "content-type": "application/octet-stream" });
  assert.equal(up.status, 201, JSON.stringify(up.data));
  assert.equal(up.data.file.name, "api-上传.txt");
  assert.equal(up.data.file.size, payload.length);
  assert.ok(up.data.share && up.data.share.id);
  assert.match(up.data.share.url, /\/f\/[a-z0-9]{10}$/);
  const apiFileId = up.data.file.id;

  const list = await raw.json("GET", "/api/v1/files", undefined, auth);
  assert.equal(list.status, 200);
  assert.ok(list.data.items.some((f) => f.id === apiFileId));
  assert.equal(list.data.items.find((f) => f.id === apiFileId).rawUrl, `/api/v1/files/${apiFileId}/raw`);

  const download = await raw("GET", `/api/v1/files/${apiFileId}/download`, undefined, auth);
  assert.equal(download.status, 200);
  assert.equal(Buffer.from(await download.arrayBuffer()).toString(), payload.toString());

  const share = await raw.json("POST", `/api/v1/files/${apiFileId}/share`, {}, auth);
  assert.equal(share.status, 201);
  assert.ok(share.data.share.url);

  // 其他人的令牌/会话无法访问该文件（用 bob 的 Cookie 尝试）
  const bobTry = await state.bob.json("GET", `/api/v1/files/${apiFileId}/raw`);
  assert.equal(bobTry.status, 404);

  const del = await raw.json("DELETE", `/api/v1/files/${apiFileId}`, undefined, auth);
  assert.equal(del.status, 200);

  // 吊销令牌
  const revoke = await state.admin.json("DELETE", `/api/tokens/${state.tokenId}`);
  assert.equal(revoke.status, 200);
  const revoked = await raw.json("GET", "/api/v1/me", undefined, auth);
  assert.equal(revoked.status, 401);
});

test("页面与静态资源", async () => {
  const home = await state.anon("GET", "/");
  assert.equal(home.status, 200);
  const html = await home.text();
  assert.match(html, /app\.js/);
  assert.match(html, /preview\.js/);

  for (const p of ["/static/app.js", "/static/app.css", "/static/preview.js", "/static/preview.css", "/static/share.js", "/static/share.css"]) {
    const r = await state.anon("GET", p);
    assert.equal(r.status, 200, p + " 应可访问");
  }
  const sw = await state.anon("GET", "/sw.js");
  assert.equal(sw.status, 200);
  assert.match(sw.headers.get("content-type") || "", /javascript/);
  const swText = await sw.text();
  assert.match(swText, /backgroundfetchsuccess/);
  assert.match(swText, /\/api\/uploads\//);
  for (const p of ["/vendor/qrcode.js", "/vendor/jszip.js", "/vendor/marked.js", "/vendor/purify.js", "/vendor/hljs.js"]) {
    const r = await state.anon("GET", p);
    assert.equal(r.status, 200, p + " 应可访问");
  }
  const notAllowed = await state.anon("GET", "/vendor/../package.json");
  assert.notEqual(notAllowed.status, 200);
  const api404 = await state.anon.json("GET", "/api/not-exist");
  assert.equal(api404.status, 404);
  assert.ok(api404.data.error);

  // 已登录用户访问根路径仍然返回 SPA 外壳
  const spa = await state.admin("GET", "/");
  assert.equal(spa.status, 200);
});

test("退出登录后会话失效", async () => {
  const out = await state.bob.json("POST", "/api/auth/logout");
  assert.equal(out.status, 200);
  const me = await state.bob.json("GET", "/api/auth/me");
  assert.equal(me.data.user, null);
  const list = await state.bob.json("GET", "/api/files");
  assert.equal(list.status, 401);
});

test("上传暂停（服务端 hold）与后台任务 job 锁", async () => {
  const buf = crypto.randomBytes(900 * 1024); // 站点分块 256KB → 4 个分块
  const init = await state.admin.json("POST", "/api/uploads", { name: "hold-test.bin", size: buf.length, mime: "application/octet-stream" });
  assert.equal(init.status, 201, JSON.stringify(init.data));
  const up = init.data.upload;
  assert.equal(up.chunkSize, 262144);
  assert.equal(up.totalChunks, 4);
  const slice = (idx) => buf.subarray(idx * up.chunkSize, Math.min(buf.length, (idx + 1) * up.chunkSize));
  const put = (idx) => state.admin("PUT", `/api/uploads/${up.id}/chunks/${idx}`, slice(idx), { "content-type": "application/octet-stream" });
  assert.equal((await put(0)).status, 200);
  // 暂停：分块被拒绝 409
  assert.equal((await state.admin.json("POST", `/api/uploads/${up.id}/hold`)).status, 200);
  assert.equal((await put(1)).status, 409);
  // 继续：不带 job 解除暂停后恢复正常
  assert.equal((await state.admin.json("DELETE", `/api/uploads/${up.id}/hold`)).status, 200);
  for (let i = 1; i < up.totalChunks; i++) assert.equal((await put(i)).status, 200);
  // 带 job 解除暂停：旧任务的分块 409、新任务的分块 200、页面内 XHR（不带 job）仍允许
  const initJ = await state.admin.json("POST", "/api/uploads", { name: "job-lock.bin", size: buf.length, mime: "application/octet-stream" });
  const upJ = initJ.data.upload;
  assert.equal((await state.admin.json("DELETE", `/api/uploads/${upJ.id}/hold?job=jobNew`)).status, 200);
  const oldJob = await state.admin.json("PUT", `/api/uploads/${upJ.id}/chunks/0?job=jobOld`, slice(0), { "content-type": "application/octet-stream" });
  assert.equal(oldJob.status, 409);
  const newJob = await state.admin.json("PUT", `/api/uploads/${upJ.id}/chunks/0?job=jobNew`, slice(0), { "content-type": "application/octet-stream" });
  assert.equal(newJob.status, 200);
  const xhr = await state.admin.json("PUT", `/api/uploads/${upJ.id}/chunks/1`, slice(1), { "content-type": "application/octet-stream" });
  assert.equal(xhr.status, 200);
  await state.admin.json("DELETE", `/api/uploads/${upJ.id}`);
  const done = await state.admin.json("POST", `/api/uploads/${up.id}/complete`);
  assert.equal(done.status, 201, JSON.stringify(done.data));
  assert.equal(done.data.file.size, buf.length);
});
