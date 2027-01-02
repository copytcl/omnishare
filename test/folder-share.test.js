// 文件夹分享测试：创建/列表、公开页面实时同步文件夹增减、子目录导航、单文件与打包下载、密码/上限/停用、删除失效、权限隔离
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "omnishare-folder-share-"));
process.env.DATA_DIR = dataDir;
process.env.PORT = "0";
process.env.HOST = "127.0.0.1";
process.env.CHUNK_SIZE_MB = "0.25";
process.env.MAX_UPLOAD_MB = "16";
process.env.DEFAULT_QUOTA_MB = "64";

const { default: app } = await import("../server/index.js");

let server;
let base;
const state = {};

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
      const [pair] = line.split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq).trim(), val = pair.slice(eq + 1).trim();
      if (val === "") cookies.delete(name); else cookies.set(name, val);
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

async function uploadFile(client, name, content, folderId) {
  const init = await client.json("POST", "/api/uploads", { name, size: content.length, mime: "text/plain", folderId: folderId || undefined });
  assert.equal(init.status, 201, JSON.stringify(init.data));
  const up = init.data.upload;
  const put = await client("PUT", `/api/uploads/${up.id}/chunks/0`, content, { "content-type": "application/octet-stream" });
  assert.equal(put.status, 200);
  const done = await client.json("POST", `/api/uploads/${up.id}/complete`);
  assert.equal(done.status, 201, JSON.stringify(done.data));
  return done.data.file;
}

async function pageText(client, url) {
  const res = await client("GET", url);
  return { status: res.status, html: await res.text(), res };
}

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
  state.admin = makeClient();
  state.anon = makeClient();
  await state.admin.json("POST", "/api/auth/setup", { username: "admin", password: "admin123", displayName: "站长", siteName: "OmniShare 文件夹分享测试" });
});

after(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("创建文件夹分享：API 校验、序列化与统计", async () => {
  const root = await state.admin.json("POST", "/api/folders", { name: "分享资料" });
  assert.equal(root.status, 201, JSON.stringify(root.data));
  state.fRoot = root.data.folder.id;
  const sub = await state.admin.json("POST", "/api/folders", { name: "子目录", parentId: state.fRoot });
  assert.equal(sub.status, 201);
  state.fSub = sub.data.folder.id;
  const other = await state.admin.json("POST", "/api/folders", { name: "其他资料" });
  assert.equal(other.status, 201);
  state.fOther = other.data.folder.id;

  state.aFile = await uploadFile(state.admin, "a.txt", Buffer.from("alpha-content"), state.fRoot);
  state.bFile = await uploadFile(state.admin, "b.txt", Buffer.from("beta-content"), state.fSub);
  state.outsideFile = await uploadFile(state.admin, "outside.txt", Buffer.from("outside-content"), state.fOther);

  // 回收站/不存在的文件夹不能创建分享
  assert.equal((await state.admin.json("POST", "/api/folders/nope/shares", {})).status, 404);
  const noFolder = await state.admin.json("POST", "/api/folders/does-not-exist/shares", {});
  assert.equal(noFolder.status, 404);

  const created = await state.admin.json("POST", `/api/folders/${state.fRoot}/shares`, {});
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const sh = created.data.share;
  assert.equal(sh.type, "folder");
  assert.equal(sh.folderId, state.fRoot);
  assert.equal(sh.fileId, null);
  assert.match(sh.url, /\/f\/[a-z0-9]{10}$/);
  assert.equal(sh.status, "active");
  state.share = sh;

  const list = await state.admin.json("GET", `/api/folders/${state.fRoot}/shares`);
  assert.equal(list.status, 200);
  assert.equal(list.data.shares.length, 1);
  assert.equal(list.data.shares[0].id, sh.id);

  const all = await state.admin.json("GET", "/api/shares");
  const row = all.data.shares.find((s) => s.id === sh.id);
  assert.equal(row.type, "folder");
  assert.equal(row.folder.id, state.fRoot);
  assert.equal(row.folder.name, "分享资料");
  assert.equal(row.folder.deleted, false);
  assert.equal(row.folder.fileCount, 1);

  const stats = await state.admin.json("GET", "/api/stats");
  assert.equal(stats.data.shares, 1);
  assert.equal(stats.data.totalShares, 1);
});

test("公开文件夹页：列出当前文件夹内容、子目录导航与越界校验", async () => {
  const root = await pageText(state.anon, `/f/${state.share.id}`);
  assert.equal(root.status, 200);
  assert.match(root.html, /分享资料/);
  assert.match(root.html, /a\.txt/);
  assert.match(root.html, /子目录/);
  assert.match(root.html, /下载所选/);
  assert.match(root.html, /全选/);
  assert.match(root.html, /可多选下载/);
  assert.match(root.html, /class="fshare-cb"/);
  assert.equal(root.html.includes("打包下载"), false, "整夹打包按钮已改为多选下载");
  assert.match(root.html, /实时同步/);
  assert.equal(root.html.includes("b.txt"), false, "子目录里的文件不应直接列在根层");
  assert.equal(root.html.includes("outside.txt"), false, "分享范围外的文件不应出现");
  assert.equal(root.html.includes("/api/"), false);

  // 子目录页面：显示子目录内文件与路径
  const sub = await pageText(state.anon, `/f/${state.share.id}?folder=${state.fSub}`);
  assert.equal(sub.status, 200);
  assert.match(sub.html, /b\.txt/);
  assert.match(sub.html, /子目录/);
  assert.match(sub.html, new RegExp(`/f/${state.share.id}/file/${state.bFile.id}/download`));
  assert.equal(sub.html.includes("a.txt"), false, "子目录页只列当前目录文件");

  // 越界/不存在的子文件夹 → 404
  const other = await pageText(state.anon, `/f/${state.share.id}?folder=${state.fOther}`);
  assert.equal(other.status, 404);
  const missing = await pageText(state.anon, `/f/${state.share.id}?folder=nonexistent`);
  assert.equal(missing.status, 404);

  const list = await state.admin.json("GET", "/api/shares");
  assert.equal(list.data.shares.find((s) => s.id === state.share.id).viewCount, 2, "根页面与子目录页面各计 1 次访问");
});

test("文件夹分享实时同步：上传、移入移出、删除恢复、子文件夹变动", async () => {
  const url = `/f/${state.share.id}`;

  // 上传新文件到分享文件夹 → 立刻出现
  state.cFile = await uploadFile(state.admin, "c.txt", Buffer.from("gamma-content"), state.fRoot);
  let page = await pageText(state.anon, url);
  assert.match(page.html, /c\.txt/);

  // 把外部文件移入 → 出现；移出 → 消失
  let mv = await state.admin.json("POST", "/api/files/move", { ids: [state.outsideFile.id], targetId: state.fRoot });
  assert.equal(mv.status, 200);
  page = await pageText(state.anon, url);
  assert.match(page.html, /outside\.txt/);
  mv = await state.admin.json("POST", "/api/files/move", { ids: [state.outsideFile.id], targetId: state.fOther });
  assert.equal(mv.status, 200);
  page = await pageText(state.anon, url);
  assert.equal(page.html.includes("outside.txt"), false);

  // 删除文件（进回收站）→ 从分享消失且不可下载；恢复 → 回来
  assert.equal((await state.admin.json("DELETE", `/api/files/${state.aFile.id}`)).status, 200);
  page = await pageText(state.anon, url);
  assert.equal(page.html.includes("a.txt"), false);
  const gone = await pageText(state.anon, `/f/${state.share.id}/file/${state.aFile.id}/download`);
  assert.equal(gone.status, 404);
  assert.match(gone.html, /文件不存在/);
  assert.equal((await state.admin.json("POST", `/api/files/${state.aFile.id}/restore`)).status, 200);
  page = await pageText(state.anon, url);
  assert.match(page.html, /a\.txt/);

  // 在分享文件夹里新建子文件夹 → 出现；移出 → 消失且不可访问；移回 → 恢复
  const nf = await state.admin.json("POST", "/api/folders", { name: "新子目录", parentId: state.fRoot });
  assert.equal(nf.status, 201);
  const nfId = nf.data.folder.id;
  page = await pageText(state.anon, url);
  assert.match(page.html, /新子目录/);
  await state.admin.json("POST", `/api/folders/${nfId}/move`, { targetId: null });
  page = await pageText(state.anon, url);
  assert.equal(page.html.includes("新子目录"), false);
  assert.equal((await pageText(state.anon, `/f/${state.share.id}?folder=${nfId}`)).status, 404);
  await state.admin.json("POST", `/api/folders/${nfId}/move`, { targetId: state.fRoot });
  page = await pageText(state.anon, url);
  assert.match(page.html, /新子目录/);
  assert.equal((await state.admin.json("DELETE", `/api/folders/${nfId}`)).status, 200);
  page = await pageText(state.anon, url);
  assert.equal(page.html.includes("新子目录"), false);

  // 重命名文件夹 → 分享页同步显示新名称
  await state.admin.json("PATCH", `/api/folders/${state.fSub}`, { name: "改名子目录" });
  page = await pageText(state.anon, url);
  assert.match(page.html, /改名子目录/);
  assert.equal(page.html.includes("子目录/"), false);
  const sub = await pageText(state.anon, `/f/${state.share.id}?folder=${state.fSub}`);
  assert.equal(sub.status, 200);
  assert.match(sub.html, /改名子目录/);
});

test("文件夹分享下载：单文件下载与整夹打包 ZIP", async () => {
  // 单文件下载：内容正确、计数增加
  const before = (await state.admin.json("GET", "/api/shares")).data.shares.find((s) => s.id === state.share.id);
  const dl = await state.anon("GET", `/f/${state.share.id}/file/${state.aFile.id}/download`);
  assert.equal(dl.status, 200);
  assert.match(dl.headers.get("content-disposition"), /attachment/);
  assert.equal(await dl.text(), "alpha-content");
  const afterDl = (await state.admin.json("GET", "/api/shares")).data.shares.find((s) => s.id === state.share.id);
  assert.equal(afterDl.downloadCount, before.downloadCount + 1);

  // 分享范围外的文件不能通过分享下载
  const forbidden = await pageText(state.anon, `/f/${state.share.id}/file/${state.outsideFile.id}/download`);
  assert.equal(forbidden.status, 404);
  assert.match(forbidden.html, /文件不存在/);

  // 整夹打包：包含根层文件 + 子目录文件，保留相对路径，不含范围外文件
  const zipRes = await state.anon("GET", `/f/${state.share.id}/download`);
  assert.equal(zipRes.status, 200);
  assert.match(zipRes.headers.get("content-type"), /application\/zip/);
  assert.match(zipRes.headers.get("content-disposition"), /\.zip/);
  const zipBuf = Buffer.from(await zipRes.arrayBuffer());
  const zip = await JSZip.loadAsync(zipBuf);
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  assert.ok(names.includes("a.txt"), JSON.stringify(names));
  assert.ok(names.includes("c.txt"), JSON.stringify(names));
  assert.ok(names.includes("改名子目录/b.txt"), JSON.stringify(names));
  assert.equal(names.includes("outside.txt"), false);
  assert.equal(await zip.file("a.txt").async("string"), "alpha-content");
  assert.equal(await zip.file("改名子目录/b.txt").async("string"), "beta-content");
  const afterZip = (await state.admin.json("GET", "/api/shares")).data.shares.find((s) => s.id === state.share.id);
  assert.equal(afterZip.downloadCount, afterDl.downloadCount + 1);

  // ?dl=1 同样触发整夹打包下载（直链语义不变）
  const direct = await state.anon("GET", `/f/${state.share.id}?dl=1`);
  assert.equal(direct.status, 200);
  assert.match(direct.headers.get("content-type"), /application\/zip/);
  await direct.arrayBuffer();

  // 多选下载：只打包所选文件
  const pickFiles = await state.anon("GET", `/f/${state.share.id}/download?ids=${encodeURIComponent(`f:${state.aFile.id},f:${state.cFile.id}`)}`);
  assert.equal(pickFiles.status, 200);
  assert.match(pickFiles.headers.get("content-disposition"), /%E5%B7%B2%E9%80%89\.zip/);
  const pickZip = await JSZip.loadAsync(Buffer.from(await pickFiles.arrayBuffer()));
  const pickNames = Object.keys(pickZip.files).filter((n) => !pickZip.files[n].dir).sort();
  assert.deepEqual(pickNames, ["a.txt", "c.txt"]);
  assert.equal(await pickZip.file("a.txt").async("string"), "alpha-content");

  // 多选下载：选文件夹 = 整个子目录（保留相对路径）
  const pickFolder = await state.anon("GET", `/f/${state.share.id}/download?ids=${encodeURIComponent(`d:${state.fSub}`)}`);
  assert.equal(pickFolder.status, 200);
  assert.match(pickFolder.headers.get("content-disposition"), /%E6%94%B9%E5%90%8D%E5%AD%90%E7%9B%AE%E5%BD%95\.zip/);
  const folderZip = await JSZip.loadAsync(Buffer.from(await pickFolder.arrayBuffer()));
  assert.deepEqual(Object.keys(folderZip.files).filter((n) => !folderZip.files[n].dir), ["改名子目录/b.txt"]);

  // 多选下载：文件 + 文件夹混合选择；同时选中文件夹内文件不会重复打包
  const mixed = await state.anon("GET", `/f/${state.share.id}/download?ids=${encodeURIComponent(`f:${state.aFile.id},d:${state.fSub},f:${state.bFile.id}`)}`);
  assert.equal(mixed.status, 200);
  const mixedZip = await JSZip.loadAsync(Buffer.from(await mixed.arrayBuffer()));
  assert.deepEqual(Object.keys(mixedZip.files).filter((n) => !mixedZip.files[n].dir).sort(), ["a.txt", "改名子目录/b.txt"]);

  // 多选下载：越界 / 无效 / 空选择不返回整夹内容
  for (const ids of [`f:${state.outsideFile.id}`, `d:${state.fOther}`, "f:doesnotexist", "garbage", ","]) {
    const bad = await pageText(state.anon, `/f/${state.share.id}/download?ids=${encodeURIComponent(ids)}`);
    assert.equal(bad.status, 400, `ids=${ids} 应返回 400`);
    assert.match(bad.html, /没有可下载的文件/);
  }

  // 空文件夹分享：页面提示空，打包下载给出提示而不是坏包
  const empty = await state.admin.json("POST", "/api/folders", { name: "空文件夹" });
  state.fEmpty = empty.data.folder.id;
  const emptyShare = await state.admin.json("POST", `/api/folders/${state.fEmpty}/shares`, {});
  assert.equal(emptyShare.status, 201);
  state.emptyShare = emptyShare.data.share;
  const emptyPage = await pageText(state.anon, `/f/${state.emptyShare.id}`);
  assert.equal(emptyPage.status, 200);
  assert.match(emptyPage.html, /还没有文件/);
  const emptyZip = await pageText(state.anon, `/f/${state.emptyShare.id}/download`);
  assert.equal(emptyZip.status, 200);
  assert.match(emptyZip.html, /还没有文件/);
});

test("文件夹分享的密码、有效期、次数上限、停用与删除", async () => {
  const created = await state.admin.json("POST", `/api/folders/${state.fRoot}/shares`, { password: "fld-secret", expiresInDays: 7, maxDownloads: 2, note: "给团队" });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const sh = created.data.share;
  state.pwShare = sh;
  assert.equal(sh.hasPassword, true);
  assert.equal(sh.maxDownloads, 2);
  assert.ok(sh.expiresAt);
  assert.equal(JSON.stringify(sh).includes("fld-secret"), false, "分享对象不应泄露明文密码");

  // 未解锁：401 + 密码页（显示文件夹名）
  const locked = await pageText(state.anon, `/f/${sh.id}`);
  assert.equal(locked.status, 401);
  assert.match(locked.html, /请输入分享密码/);
  assert.match(locked.html, /分享资料/);
  assert.match(locked.html, /文件夹/);

  // 错误密码
  const bad = await state.anon("POST", `/f/${sh.id}/unlock`, new URLSearchParams({ password: "wrong", next: "" }), { "content-type": "application/x-www-form-urlencoded" });
  assert.equal(bad.status, 401);

  // 正确密码 → 解锁 Cookie
  const unlock = await state.anon("POST", `/f/${sh.id}/unlock`, new URLSearchParams({ password: "fld-secret", next: "" }), { "content-type": "application/x-www-form-urlencoded" });
  assert.equal(unlock.status, 302);
  assert.ok(state.anon.cookies.has(`osu_${sh.id}`));

  const ok = await pageText(state.anon, `/f/${sh.id}`);
  assert.equal(ok.status, 200);
  assert.match(ok.html, /a\.txt/);
  assert.match(ok.html, /已通过密码验证/);

  // 下载次数：2 次后耗尽
  const d1 = await state.anon("GET", `/f/${sh.id}/file/${state.aFile.id}/download`);
  assert.equal(d1.status, 200); await d1.arrayBuffer();
  const d2 = await state.anon("GET", `/f/${sh.id}/file/${state.cFile.id}/download`);
  assert.equal(d2.status, 200); await d2.arrayBuffer();
  const d3 = await state.anon("GET", `/f/${sh.id}/file/${state.aFile.id}/download`);
  assert.equal(d3.status, 410);
  const pageExhausted = await pageText(state.anon, `/f/${sh.id}`);
  assert.equal(pageExhausted.status, 410);
  assert.match(pageExhausted.html, /下载次数已用完/);

  // 所有者查看密码原文
  const reveal = await state.admin.json("POST", `/api/shares/${sh.id}/reveal`);
  assert.equal(reveal.data.password, "fld-secret");

  // 提高上限 → 恢复；停用 → 410；重新启用并清空密码 → 免密访问
  const up = await state.admin.json("PATCH", `/api/shares/${sh.id}`, { maxDownloads: 10 });
  assert.equal(up.data.share.status, "active");
  const dis = await state.admin.json("PATCH", `/api/shares/${sh.id}`, { disabled: true });
  assert.equal(dis.data.share.status, "disabled");
  assert.equal((await state.anon("GET", `/f/${sh.id}`)).status, 410);
  const en = await state.admin.json("PATCH", `/api/shares/${sh.id}`, { disabled: false, password: "" });
  assert.equal(en.data.share.status, "active");
  assert.equal(en.data.share.hasPassword, false);
  const noPw = await pageText(state.anon, `/f/${sh.id}`);
  assert.equal(noPw.status, 200);

  // 删除链接 → 立即失效
  assert.equal((await state.admin.json("DELETE", `/api/shares/${sh.id}`)).status, 200);
  assert.equal((await state.anon("GET", `/f/${sh.id}`)).status, 404);
  const list = await state.admin.json("GET", `/api/folders/${state.fRoot}/shares`);
  assert.equal(list.data.shares.some((s) => s.id === sh.id), false);
});

test("删除分享文件夹后链接失效并标记已删除", async () => {
  const f = await state.admin.json("POST", "/api/folders", { name: "临时分享夹" });
  const folderId = f.data.folder.id;
  await uploadFile(state.admin, "tmp.txt", Buffer.from("tmp"), folderId);
  const sh = (await state.admin.json("POST", `/api/folders/${folderId}/shares`, {})).data.share;
  assert.equal((await pageText(state.anon, `/f/${sh.id}`)).status, 200);

  const del = await state.admin.json("DELETE", `/api/folders/${folderId}`);
  assert.equal(del.status, 200);
  const gone = await pageText(state.anon, `/f/${sh.id}`);
  assert.equal(gone.status, 404);
  assert.match(gone.html, /文件夹不存在或已被删除/);
  // 已删除文件夹不能新建分享
  assert.equal((await state.admin.json("POST", `/api/folders/${folderId}/shares`, {})).status, 404);

  const all = await state.admin.json("GET", "/api/shares");
  const row = all.data.shares.find((s) => s.id === sh.id);
  assert.ok(row);
  assert.equal(row.folder.deleted, true);
});

test("权限隔离：其他用户不能管理别人的文件夹分享", async () => {
  const u = await state.admin.json("POST", "/api/admin/users", { username: "bob", password: "bob12345", displayName: "Bob" });
  assert.equal(u.status, 201, JSON.stringify(u.data));
  const bob = makeClient();
  assert.equal((await bob.json("POST", "/api/auth/login", { username: "bob", password: "bob12345" })).status, 200);

  assert.equal((await bob.json("GET", `/api/folders/${state.fRoot}/shares`)).status, 404);
  assert.equal((await bob.json("POST", `/api/folders/${state.fRoot}/shares`, {})).status, 404);
  assert.equal((await bob.json("PATCH", `/api/shares/${state.share.id}`, { disabled: true })).status, 404);
  assert.equal((await bob.json("DELETE", `/api/shares/${state.share.id}`)).status, 404);
  assert.equal((await bob.json("POST", `/api/shares/${state.share.id}/reveal`)).status, 404);
  const list = await bob.json("GET", "/api/shares");
  assert.equal(list.data.shares.some((s) => s.id === state.share.id), false);

  // 公开链接不受影响
  assert.equal((await pageText(state.anon, `/f/${state.share.id}`)).status, 200);
});
