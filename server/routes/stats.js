// 用户自己的数据概览（首页统计卡片、类型分布、14 天趋势）
import { Router } from "express";
import { db } from "../db.js";
import { requireAuth } from "../auth.js";
import { shareStatus } from "../serialize.js";
import { wrap } from "../utils.js";

const router = Router();

router.get("/stats", requireAuth, wrap(async (req, res) => {
  const uid = req.user.id;

  const agg = await db.prepare(`
    SELECT COUNT(*) AS c, COALESCE(SUM(size), 0) AS s, COALESCE(SUM(download_count), 0) AS d
    FROM files WHERE owner_id = ? AND deleted_at IS NULL
  `).get(uid);
  const trash = await db.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(size), 0) AS s FROM files WHERE owner_id = ? AND deleted_at IS NOT NULL").get(uid);
  const allDownloads = (await db.prepare("SELECT COALESCE(SUM(download_count), 0) AS d FROM files WHERE owner_id = ?").get(uid)).d;
  const shares = await db.prepare("SELECT s.* FROM shares s LEFT JOIN files f ON f.id = s.file_id LEFT JOIN folders fo ON fo.id = s.folder_id WHERE COALESCE(f.owner_id, fo.owner_id) = ?").all(uid);
  const activeShares = shares.filter((s) => shareStatus(s) === "active").length;
  const totalViews = shares.reduce((a, s) => a + Number(s.view_count || 0), 0);

  const since7 = new Date(Date.now() - 7 * 86400_000).toISOString();
  const downloads7d = (await db.prepare(`
    SELECT COUNT(*) AS c FROM download_logs l JOIN files f ON f.id = l.file_id
    WHERE f.owner_id = ? AND l.kind = 'download' AND l.created_at >= ?
  `).get(uid, since7)).c;

  const kinds = (await db.prepare(`
    SELECT kind, COUNT(*) AS c, COALESCE(SUM(size), 0) AS s FROM files
    WHERE owner_id = ? AND deleted_at IS NULL GROUP BY kind ORDER BY s DESC
  `).all(uid)).map((k) => ({ kind: k.kind, count: Number(k.c), size: Number(k.s) }));

  const since14 = new Date(Date.now() - 13 * 86400_000).toISOString().slice(0, 10);
  const upRows = await db.prepare(`
    SELECT substr(created_at, 1, 10) AS d, COUNT(*) AS c, COALESCE(SUM(size), 0) AS s
    FROM files WHERE owner_id = ? AND created_at >= ? GROUP BY d
  `).all(uid, since14);
  const downRows = await db.prepare(`
    SELECT substr(l.created_at, 1, 10) AS d, COUNT(*) AS c
    FROM download_logs l JOIN files f ON f.id = l.file_id
    WHERE f.owner_id = ? AND l.kind = 'download' AND l.created_at >= ? GROUP BY d
  `).all(uid, since14);
  const upMap = new Map(upRows.map((r) => [r.d, r]));
  const downMap = new Map(downRows.map((r) => [r.d, r]));
  const trend = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    trend.push({ date: d, uploads: Number(upMap.get(d)?.c || 0), uploadBytes: Number(upMap.get(d)?.s || 0), downloads: Number(downMap.get(d)?.c || 0) });
  }

  res.json({
    files: Number(agg.c),
    storageBytes: Number(agg.s),
    trashCount: Number(trash.c),
    trashBytes: Number(trash.s),
    downloads: Number(allDownloads),
    downloads7d: Number(downloads7d),
    views: Number(totalViews),
    shares: Number(activeShares),
    totalShares: shares.length,
    kinds,
    trend,
  });
}));

export default router;