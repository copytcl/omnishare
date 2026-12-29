// 文件夹功能测试：新建/重命名/移动/删除文件夹，文件按文件夹列举、移动、复制、回收站恢复回退、权限隔离
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "omnishare-folders-"));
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

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
  state.admin = makeClient();
  await state.admin.json("POST", "/api/auth/setup", { username: "admin", password: "admin123", displayName: "站长", siteName: "OmniShare 文件夹测试" });
});

after(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("新建嵌套文件夹、重名校验与树接口", async () => {
  const a = await state.admin.json("POST", "/api/folders", { name: "照片" });
  assert.equal(a.status, 201, JSON.stringify(a.data));
  assert.equal(a.data.folder.name, "照片");
  assert.equal(a.data.folder.parentId, null);
  const b = await state.admin.json("POST", "/api/folders", { name: "2026", parentId: a.data.folder.id });
  assert.equal(b.status, 201);
  assert.equal(b.data.folder.parentId, a.data.folder.id);
  const c = await state.admin.json("POST", "/api/folders", { name: "旅行", parentId: b.data.folder.id });
  assert.equal(c.status, 201);

  // 同目录重名 → 409（大小写不敏感）；不同目录同名允许
  const dup = await state.admin.json("POST", "/api/folders", { name: "照片" });
  assert.equal(dup.status, 409);
  const okOther = await state.admin.json("POST", "/api/folders", { name: "照片", parentId: a.data.folder.id });
  assert.equal(okOther.status, 201);
  await state.admin.json("DELETE", `/api/folders/${okOther.data.folder.id}`);

  // 非法名称
  const empty = await state.admin.json("POST", "/api/folders", { name: "  ///  " });
  assert.equal(empty.status, 400);
  // 父目录不存在
  const noParent = await state.admin.json("POST", "/api/folders", { name: "x", parentId: "nonexistent" });
  assert.equal(noParent.status, 404);

  const tree = await state.admin.json("GET", "/api/folders/tree");
  assert.equal(tree.status, 200);
  assert.equal(tree.data.folders.length, 3);

  state.fA = a.data.folder.id;
  state.fB = b.data.folder.id;
  state.fC = c.data.folder.id;
});

test("上传到指定文件夹、按文件夹列举与路径", async () => {
  const fA = await uploadFile(state.admin, "inside-a.txt", Buffer.from("folder-a-content"), state.fA);
  assert.equal(fA.folderId, state.fA);
  const nested = await uploadFile(state.admin, "inside-c.txt", Buffer.from("folder-c-content"), state.fC);
  assert.equal(nested.folderId, state.fC);

  // 上传到不存在的文件夹 → 404
  const bad = await state.admin.json("POST", "/api/uploads", { name: "x.txt", size: 1, mime: "text/plain", folderId: "nope" });
  assert.equal(bad.status, 404);

  // 根目录：只有 1 个根文件夹（照片），不含任何文件
  const root = await state.admin.json("GET", "/api/files");
  assert.equal(root.status, 200);
  assert.equal(root.data.items.length, 0);
  assert.equal(root.data.folders.length, 1);
  assert.equal(root.data.folders[0].id, state.fA);
  assert.equal(root.data.folders[0].fileCount, 1); // 直接包含的 inside-a.txt
  assert.equal(root.data.currentFolder, null);
  assert.deepEqual(root.data.path, []);

  // 文件夹 A：子文件夹 B，文件 inside-a.txt，路径 [A]
  const listA = await state.admin.json("GET", `/api/files?folder=${state.fA}`);
  assert.equal(listA.data.items.length, 1);
  assert.equal(listA.data.items[0].name, "inside-a.txt");
  assert.equal(listA.data.folders.length, 1);
  assert.equal(listA.data.folders[0].id, state.fB);
  assert.equal(listA.data.currentFolder.id, state.fA);
  assert.deepEqual(listA.data.path.map((p) => p.id), [state.fA]);

  // 文件夹 C：文件 + 完整路径 [A, B, C]
  const listC = await state.admin.json("GET", `/api/files?folder=${state.fC}`);
  assert.equal(listC.data.items.length, 1);
  assert.equal(listC.data.items[0].name, "inside-c.txt");
  assert.deepEqual(listC.data.path.map((p) => p.id), [state.fA, state.fB, state.fC]);

  // 搜索跨文件夹
  const search = await state.admin.json("GET", "/api/files?q=" + encodeURIComponent("inside-c") + `&folder=${state.fA}`);
  assert.equal(search.data.items.length, 1);
  assert.equal(search.data.items[0].id, nested.id);
  assert.equal(search.data.folders.length, 0);

  // 不存在的文件夹 → 404
  const missing = await state.admin.json("GET", "/api/files?folder=nonexistent");
  assert.equal(missing.status, 404);

  state.fileA = fA.id;
  state.fileC = nested.id;
});

test("文件移动、跨文件夹移动与边界校验", async () => {
  const rootFile = await uploadFile(state.admin, "root.txt", Buffer.from("root-content"));

  // 根目录文件移到 B
  const mv = await state.admin.json("POST", "/api/files/move", { ids: [rootFile.id], targetId: state.fB });
  assert.equal(mv.status, 200, JSON.stringify(mv.data));
  assert.equal(mv.data.affected, 1);
  const listB = await state.admin.json("GET", `/api/files?folder=${state.fB}`);
  assert.ok(listB.data.items.some((f) => f.id === rootFile.id && f.folderId === state.fB));
  const root = await state.admin.json("GET", "/api/files");
  assert.equal(root.data.items.length, 0);

  // 移回根目录（targetId 为空）
  const back = await state.admin.json("POST", "/api/files/move", { ids: [rootFile.id], targetId: null });
  assert.equal(back.status, 200);
  const root2 = await state.admin.json("GET", "/api/files");
  assert.ok(root2.data.items.some((f) => f.id === rootFile.id && f.folderId === null));

  // 目标文件夹不存在 → 404
  const bad = await state.admin.json("POST", "/api/files/move", { ids: [rootFile.id], targetId: "nope" });
  assert.equal(bad.status, 404);
  // 空选择 → 400
  const empty = await state.admin.json("POST", "/api/files/move", { ids: [] });
  assert.equal(empty.status, 400);

  // 把 rootFile 移到 C 备用
  await state.admin.json("POST", "/api/files/move", { ids: [rootFile.id], targetId: state.fC });
  state.rootFileId = rootFile.id;
});

test("复制文件：新副本、自动重命名、内容一致、省略目标则复制到原文件夹", async () => {
  const src = (await state.admin.json("GET", `/api/files/${state.rootFileId}`)).data.file;
  // 复制到根目录
  const c1 = await state.admin.json("POST", "/api/files/copy", { ids: [src.id], targetId: null });
  assert.equal(c1.status, 201, JSON.stringify(c1.data));
  assert.equal(c1.data.files.length, 1);
  const copy1 = c1.data.files[0];
  assert.equal(copy1.name, "root (副本).txt");
  assert.equal(copy1.folderId, null);
  assert.notEqual(copy1.id, src.id);

  // 再复制一份到根目录 → (副本 2)
  const c2 = await state.admin.json("POST", "/api/files/copy", { ids: [src.id], targetId: null });
  assert.equal(c2.status, 201);
  assert.equal(c2.data.files[0].name, "root (副本 2).txt");

  // 内容一致
  const raw = await state.admin("GET", `/api/files/${copy1.id}/raw`);
  assert.equal(await raw.text(), "root-content");

  // 省略 targetId → 复制到原文件夹（C）
  const c3 = await state.admin.json("POST", "/api/files/copy", { ids: [src.id] });
  assert.equal(c3.status, 201);
  assert.equal(c3.data.files[0].folderId, state.fC);
  assert.equal(c3.data.files[0].name, "root (副本).txt");

  // 空选择 / 目标不存在
  assert.equal((await state.admin.json("POST", "/api/files/copy", { ids: [] })).status, 400);
  assert.equal((await state.admin.json("POST", "/api/files/copy", { ids: [src.id], targetId: "nope" })).status, 404);

  state.copyRootId = copy1.id;
});

test("文件夹重命名与移动（禁止移入自身或后代）", async () => {
  // 重命名
  const ren = await state.admin.json("PATCH", `/api/folders/${state.fC}`, { name: "旅行照片" });
  assert.equal(ren.status, 200);
  assert.equal(ren.data.folder.name, "旅行照片");
  // 同级重名 → 409（在 A 里建一个和 B 同级的目录，改名为 B 的名字）
  const sib = await state.admin.json("POST", "/api/folders", { name: "临时同级", parentId: state.fA });
  assert.equal(sib.status, 201);
  const dup = await state.admin.json("PATCH", `/api/folders/${sib.data.folder.id}`, { name: "2026" });
  assert.equal(dup.status, 409);
  assert.equal((await state.admin.json("DELETE", `/api/folders/${sib.data.folder.id}`)).status, 200);

  // 把 A 移进 C（C 是 A 的后代）→ 400
  const cyc = await state.admin.json("POST", `/api/folders/${state.fA}/move`, { targetId: state.fC });
  assert.equal(cyc.status, 400);
  // 移进自己 → 400
  const self = await state.admin.json("POST", `/api/folders/${state.fA}/move`, { targetId: state.fA });
  assert.equal(self.status, 400);

  // 把 C 移到根目录 → parentId null，再移回 B
  const toRoot = await state.admin.json("POST", `/api/folders/${state.fC}/move`, { targetId: null });
  assert.equal(toRoot.status, 200);
  assert.equal(toRoot.data.folder.parentId, null);
  const listA = await state.admin.json("GET", `/api/files?folder=${state.fA}`);
  assert.equal(listA.data.folders.length, 1); // 只剩 B
  const backToB = await state.admin.json("POST", `/api/folders/${state.fC}/move`, { targetId: state.fB });
  assert.equal(backToB.status, 200);
  assert.equal(backToB.data.folder.parentId, state.fB);
});

test("多选移动接口（文件夹 + 文件混合）", async () => {
  const extra = await uploadFile(state.admin, "extra.txt", Buffer.from("extra"));
  // 文件移动到 B 的同时，把子文件夹「照片」(? 先建一个临时文件夹) 移动到 B
  const tmp = await state.admin.json("POST", "/api/folders", { name: "临时" });
  assert.equal(tmp.status, 201);
  const r = await state.admin.json("POST", "/api/files/move", { ids: [extra.id], folderIds: [tmp.data.folder.id], targetId: state.fB });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.affected, 2);
  const listB = await state.admin.json("GET", `/api/files?folder=${state.fB}`);
  assert.ok(listB.data.items.some((f) => f.id === extra.id));
  assert.ok(listB.data.folders.some((fo) => fo.id === tmp.data.folder.id));
  state.tmpFolder = tmp.data.folder.id;
  state.extraId = extra.id;
});

test("删除文件夹：子树与文件进回收站，恢复文件回根目录，访问已删文件夹 404", async () => {
  // C 里有 root.txt 和它的副本
  const del = await state.admin.json("DELETE", `/api/folders/${state.fC}`);
  assert.equal(del.status, 200, JSON.stringify(del.data));
  assert.equal(del.data.foldersRemoved, 1);
  assert.ok(del.data.filesTrashed >= 2);
  assert.equal((await state.admin.json("GET", `/api/files?folder=${state.fC}`)).status, 404);

  const tree = await state.admin.json("GET", "/api/folders/tree");
  assert.equal(tree.data.folders.some((f) => f.id === state.fC), false);

  // 回收站里能看到文件；恢复后因原文件夹已删除 → folderId 变为 null（回根目录）
  const trash = await state.admin.json("GET", "/api/files?view=trash");
  const trashed = trash.data.items.find((f) => f.id === state.rootFileId);
  assert.ok(trashed, "被删文件夹内的文件应进入回收站");
  assert.equal(trashed.folderId, state.fC);
  const restore = await state.admin.json("POST", `/api/files/${state.rootFileId}/restore`);
  assert.equal(restore.status, 200);
  assert.equal(restore.data.file.folderId, null);
  const root = await state.admin.json("GET", "/api/files");
  assert.ok(root.data.items.some((f) => f.id === state.rootFileId));

  // 整个根目录文件夹「照片」递归删除：A + B + 临时（C 已删）共 3 个，B 里的文件全部进回收站
  const delA = await state.admin.json("DELETE", `/api/folders/${state.fA}`);
  assert.equal(delA.status, 200, JSON.stringify(delA.data));
  assert.equal(delA.data.foldersRemoved, 3);
  assert.ok(delA.data.filesTrashed >= 2, JSON.stringify(delA.data)); // inside-a.txt + extra.txt
  const tree2 = await state.admin.json("GET", "/api/folders/tree");
  assert.equal(tree2.data.folders.length, 0);
  // 已删文件夹不能作为移动/复制/上传目标
  assert.equal((await state.admin.json("POST", "/api/files/move", { ids: [state.rootFileId], targetId: state.fB })).status, 404);
  assert.equal((await state.admin.json("POST", "/api/folders", { name: "x", parentId: state.fB })).status, 404);
});

test("权限隔离：其他用户看不到、也操作不了别人的文件夹与文件", async () => {
  // 管理员再建一个文件夹放文件
  const f = await state.admin.json("POST", "/api/folders", { name: "私有" });
  assert.equal(f.status, 201);
  const priv = await uploadFile(state.admin, "secret.txt", Buffer.from("secret"), f.data.folder.id);

  // 管理员创建第二个用户
  const u = await state.admin.json("POST", "/api/admin/users", { username: "bob", password: "bob12345", displayName: "Bob" });
  assert.equal(u.status, 201, JSON.stringify(u.data));
  const bob = makeClient();
  const login = await bob.json("POST", "/api/auth/login", { username: "bob", password: "bob12345" });
  assert.equal(login.status, 200);

  // bob 的树为空，获取管理员文件夹 404
  const tree = await bob.json("GET", "/api/folders/tree");
  assert.equal(tree.data.folders.length, 0);
  assert.equal((await bob.json("GET", `/api/files?folder=${f.data.folder.id}`)).status, 404);
  // 不能把文件移进/复制进别人的文件夹，也不能移动/重命名/删除别人的文件夹
  // bob 移动不属于自己的文件：没有命中任何文件 → 400
  assert.equal((await bob.json("POST", "/api/files/move", { ids: [priv.id], targetId: null })).status, 400);
  const own = await uploadFile(bob, "bob.txt", Buffer.from("bob"));
  assert.equal((await bob.json("POST", "/api/files/move", { ids: [own.id], targetId: f.data.folder.id })).status, 404);
  assert.equal((await bob.json("POST", "/api/files/copy", { ids: [own.id], targetId: f.data.folder.id })).status, 404);
  assert.equal((await bob.json("POST", "/api/folders", { name: "x", parentId: f.data.folder.id })).status, 404);
  assert.equal((await bob.json("PATCH", `/api/folders/${f.data.folder.id}`, { name: "抢走" })).status, 404);
  assert.equal((await bob.json("POST", `/api/folders/${f.data.folder.id}/move`, { targetId: null })).status, 404);
  assert.equal((await bob.json("DELETE", `/api/folders/${f.data.folder.id}`)).status, 404);
  // 管理员文件夹与文件安然无恙
  const still = await state.admin.json("GET", `/api/files?folder=${f.data.folder.id}`);
  assert.equal(still.data.items.length, 1);
  assert.equal(still.data.items[0].id, priv.id);
});