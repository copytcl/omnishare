// 数据库行 → API JSON 的统一序列化
import { quotaOf, usedBytesOf } from "./db.js";
import { kindOf, previewKind } from "./media.js";
import { decryptSecret } from "./utils.js";

export async function serializeUser(row, { withUsage = true } = {}) {
  const quotaBytes = await quotaOf(row);
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name || row.username,
    role: row.role,
    isAdmin: row.role === "admin",
    quotaBytes,
    quotaIsDefault: row.quota_bytes === null || row.quota_bytes === undefined,
    usedBytes: withUsage ? await usedBytesOf(row.id) : undefined,
    disabled: !!row.disabled,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at || null,
  };
}

export function serializeFile(row, extra = {}) {
  return {
    id: row.id,
    name: row.name,
    size: Number(row.size),
    mime: row.mime,
    kind: row.kind || kindOf(row.name, row.mime),
    previewKind: previewKind(row.name, row.mime),
    starred: !!row.starred,
    downloadCount: Number(row.download_count || 0),
    shareCount: row.share_count !== undefined ? Number(row.share_count) : undefined,
    sha256: row.sha256 || null,
    folderId: row.folder_id || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at || null,
    ...extra,
  };
}

export function serializeFolder(row, extra = {}) {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parent_id || null,
    fileCount: row.file_count !== undefined ? Number(row.file_count) : undefined,
    shareCount: row.share_count !== undefined ? Number(row.share_count) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...extra,
  };
}

export function shareStatus(s) {
  if (s.disabled) return "disabled";
  if (s.expires_at && s.expires_at <= new Date().toISOString()) return "expired";
  if (s.max_downloads !== null && s.max_downloads !== undefined && Number(s.download_count) >= Number(s.max_downloads)) return "exhausted";
  return "active";
}

export function serializeShare(row, baseUrl, { includePassword = false, includeFile = false } = {}) {
  const isFolder = !!row.folder_id;
  const out = {
    id: row.id,
    type: isFolder ? "folder" : "file",
    fileId: row.file_id || null,
    folderId: row.folder_id || null,
    url: `${baseUrl}/f/${row.id}`,
    directUrl: isFolder ? null : `${baseUrl}/f/${row.id}?dl=1`,
    hasPassword: !!row.password_hash,
    expiresAt: row.expires_at || null,
    maxDownloads: row.max_downloads === null || row.max_downloads === undefined ? null : Number(row.max_downloads),
    downloadCount: Number(row.download_count || 0),
    viewCount: Number(row.view_count || 0),
    disabled: !!row.disabled,
    note: row.note || "",
    createdAt: row.created_at,
    lastAccessAt: row.last_access_at || null,
    status: shareStatus(row),
  };
  if (includePassword) out.password = row.password_enc ? decryptSecret(row.password_enc) : null;
  if (includeFile) {
    if (isFolder) {
      out.folder = {
        id: row.folder_id,
        name: row.folder_name,
        fileCount: row.folder_file_count !== undefined ? Number(row.folder_file_count) : undefined,
        deleted: !!row.folder_deleted_at,
      };
    } else {
      out.file = {
        id: row.file_id,
        name: row.file_name,
        size: Number(row.file_size),
        kind: row.file_kind,
        previewKind: row.file_preview_kind || previewKind(row.file_name, row.file_mime || ""),
        deleted: !!row.file_deleted_at,
      };
    }
  }
  return out;
}

export function baseUrlOf(req) {
  const proto = req.headers["x-forwarded-proto"] && process.env.TRUST_PROXY === "1"
    ? String(req.headers["x-forwarded-proto"]).split(",")[0].trim()
    : req.protocol;
  const host = (process.env.TRUST_PROXY === "1" && req.headers["x-forwarded-host"]) || req.headers.host;
  return `${proto}://${host}`;
}