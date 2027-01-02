// 文件夹：新建、重命名、移动、删除（文件夹连同内容进回收站）、列出全部文件夹（移动/复制弹窗用）
import { Router } from "express";
import { db, audit } from "../db.js";
import { requireAuth } from "../auth.js";
import { serializeFolder } from "../serialize.js";
import { nowIso, newId, clientIp, wrap, HttpError } from "../utils.js";

const router = Router();
router.use(requireAuth);

export function cleanFolderName(raw) {
  let s = String(raw ?? "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/[\\/]/g, "").trim();
  if (s === "." || s === "..") s = "";
  return s.slice(0, 120).trim();
}

export async function ownFolder(req, id, { allowDeleted = false } = {}) {
  const row = await db.prepare("SELECT * FROM folders WHERE id = ? AND owner_id = ?").get(String(id), req.user.id);
  if (!row || (!allowDeleted && row.deleted_at)) throw new HttpError(404, "文件夹不存在");
  return row;
}

/** 某文件夹自身 + 所有后代文件夹的 id（用于防循环移动、级联删除） */
export async function folderSubtreeIds(ownerId, rootId) {
  const rows = await db.prepare("SELECT id, parent_id FROM folders WHERE owner_id = ? AND deleted_at IS NULL").all(ownerId);
  const children = new Map();
  for (const r of rows) {
    const k = r.parent_id || "";
    if (!children.has(k)) children.set(k, []);
    children.get(k).push(r.id);
  }
  const out = [];
  const stack = [String(rootId)];
  while (stack.length) {
    const id = stack.pop();
    out.push(id);
    for (const c of children.get(id) || []) stack.push(c);
  }
  return out;
}

async function siblingNameTaken(ownerId, parentId, name, exceptId = null) {
  const row = parentId
    ? await db.prepare("SELECT id FROM folders WHERE owner_id = ? AND deleted_at IS NULL AND parent_id = ? AND LOWER(name) = LOWER(?)").get(ownerId, parentId, name)
    : await db.prepare("SELECT id FROM folders WHERE owner_id = ? AND deleted_at IS NULL AND parent_id IS NULL AND LOWER(name) = LOWER(?)").get(ownerId, name);
  return !!row && row.id !== exceptId;
}

// 全部可用文件夹（前端拼树、移动/复制选择目标用）
router.get("/tree", wrap(async (req, res) => {
  const rows = await db.prepare("SELECT fo.*, (SELECT COUNT(*) FROM files cf WHERE cf.folder_id = fo.id AND cf.deleted_at IS NULL) AS file_count, (SELECT COUNT(*) FROM shares sh WHERE sh.folder_id = fo.id AND sh.disabled = 0) AS share_count FROM folders fo WHERE fo.owner_id = ? AND fo.deleted_at IS NULL ORDER BY LOWER(fo.name) ASC").all(req.user.id);
  res.json({ folders: rows.map((r) => serializeFolder(r)) });
}));

// 新建文件夹
router.post("/", wrap(async (req, res) => {
  const name = cleanFolderName(req.body?.name);
  if (!name) throw new HttpError(400, "文件夹名称不能为空");
  let parentId = req.body?.parentId ? String(req.body.parentId) : null;
  if (parentId) await ownFolder(req, parentId);
  if (await siblingNameTaken(req.user.id, parentId, name)) throw new HttpError(409, "当前目录已存在同名文件夹");
  const id = newId(16), now = nowIso();
  await db.prepare("INSERT INTO folders (id, owner_id, name, parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, req.user.id, name, parentId, now, now);
  audit(req.user.id, "folder.create", `新建文件夹：${name}`, clientIp(req));
  res.status(201).json({ folder: serializeFolder(await db.prepare("SELECT * FROM folders WHERE id = ?").get(id)) });
}));

// 重命名
router.patch("/:id", wrap(async (req, res) => {
  const row = await ownFolder(req, req.params.id);
  const name = cleanFolderName(req.body?.name);
  if (!name) throw new HttpError(400, "文件夹名称不能为空");
  if (await siblingNameTaken(req.user.id, row.parent_id || null, name, row.id)) throw new HttpError(409, "当前目录已存在同名文件夹");
  await db.prepare("UPDATE folders SET name = ?, updated_at = ? WHERE id = ?").run(name, nowIso(), row.id);
  res.json({ folder: serializeFolder(await db.prepare("SELECT * FROM folders WHERE id = ?").get(row.id)) });
}));

// 移动到其他文件夹（targetId 为空表示根目录）
router.post("/:id/move", wrap(async (req, res) => {
  const row = await ownFolder(req, req.params.id);
  const targetId = req.body?.targetId ? String(req.body.targetId) : null;
  if (targetId) {
    await ownFolder(req, targetId);
    const subtree = await folderSubtreeIds(req.user.id, row.id);
    if (subtree.includes(targetId)) throw new HttpError(400, "不能把文件夹移动到它自己或它的子文件夹里");
  }
  await db.prepare("UPDATE folders SET parent_id = ?, updated_at = ? WHERE id = ?").run(targetId, nowIso(), row.id);
  res.json({ folder: serializeFolder(await db.prepare("SELECT * FROM folders WHERE id = ?").get(row.id)) });
}));

// 删除文件夹：文件夹树标记删除，里面未删除的文件全部移入回收站
router.delete("/:id", wrap(async (req, res) => {
  const row = await ownFolder(req, req.params.id);
  const ids = await folderSubtreeIds(req.user.id, row.id);
  const now = nowIso();
  const ph = ids.map(() => "?").join(",");
  const filesRes = await db.prepare(`UPDATE files SET deleted_at = ?, updated_at = ? WHERE owner_id = ? AND deleted_at IS NULL AND folder_id IN (${ph})`)
    .run(now, now, req.user.id, ...ids);
  const foldersRes = await db.prepare("UPDATE folders SET deleted_at = ?, updated_at = ? WHERE owner_id = ? AND deleted_at IS NULL AND id IN (" + ph + ")")
    .run(now, now, req.user.id, ...ids);
  audit(req.user.id, "folder.delete", `删除文件夹：${row.name}（含 ${filesRes.changes || 0} 个文件移入回收站）`, clientIp(req));
  res.json({ ok: true, filesTrashed: Number(filesRes.changes || 0), foldersRemoved: Number(foldersRes.changes || 0) });
}));

export default router;