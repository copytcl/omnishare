// 定时维护：清理过期回收站文件
import { db, siteLimits } from "./db.js";
import { removeStorage } from "./storage.js";

export async function purgeTrash() {
  const days = (await siteLimits()).trashRetentionDays;
  const cutoff = new Date(Date.now() - days * 86400_000).toISOString();
  const rows = await db.prepare("SELECT id, storage_key, name FROM files WHERE deleted_at IS NOT NULL AND deleted_at < ?").all(cutoff);
  for (const r of rows) {
    await removeStorage(r.storage_key);
    await db.prepare("DELETE FROM files WHERE id = ?").run(r.id);
  }
  // 已删除的文件夹超过保留期后清理记录（里面的文件已随回收站流程处理）
  await db.prepare("DELETE FROM folders WHERE deleted_at IS NOT NULL AND deleted_at < ?").run(cutoff);
  // 清理指向已不存在文件夹的分享记录
  await db.prepare("DELETE FROM shares WHERE folder_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM folders f WHERE f.id = shares.folder_id)").run();
  return rows.length;
}