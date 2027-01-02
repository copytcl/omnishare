// 服务端渲染的公开页面：分享落地页、密码验证页、状态页（过期/停用/不存在）
import { escapeHtml as esc } from "./utils.js";
import { formatBytes } from "./utils.js";
import { previewKind } from "./media.js";
import { VERSION } from "./config.js";

const ICONS = {
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  video: '<rect x="2.5" y="5" width="14" height="14" rx="3"/><path d="M16.5 10.5l5-3v9l-5-3z"/>',
  audio: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 15h8M8 18h5"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h8"/>',
  sheet: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  ppt: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M12 17v4M8 21h8"/><path d="M9 8.5h6v5H9z"/>',
  archive: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/><path d="M10 6.5h4"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  code: '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6M13.5 4l-3 16"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  ghost: '<path d="M4 20V10a8 8 0 0 1 16 0v10l-2.5-2-2.5 2-3-2-3 2-2.5-2z"/><circle cx="9" cy="10" r="1"/><circle cx="15" cy="10" r="1"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 19h16"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  shield: '<path d="M12 2l8 3.5V11c0 5-3.3 8.7-8 11-4.7-2.3-8-6-8-11V5.5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  chevronRight: '<path d="M9 6l6 6-6 6"/>',
};

export function svgIcon(name, cls = "") {
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.file}</svg>`;
}

const BRAND_LOGO = `<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset=".55" stop-color="#22d3ee"/><stop offset="1" stop-color="#34d399"/></linearGradient></defs><rect x="2" y="2" width="44" height="44" rx="13" fill="url(#lg)"/><path d="M15 25.5l9-9 9 9M24 16.5v17" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 32.5h18" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity=".7"/></svg>`;

function docShell({ title, desc = "", head = "", body, noindex = true }) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex, nofollow">' : ""}
<meta name="color-scheme" content="dark light">
<link rel="icon" type="image/svg+xml" href="/static/favicon.svg">
<link rel="stylesheet" href="/static/preview.css?v=${VERSION}">
<link rel="stylesheet" href="/static/share.css?v=${VERSION}">
${head}
</head>
<body class="share-body">
<div class="share-bg" aria-hidden="true"><span class="orb a"></span><span class="orb b"></span><span class="orb c"></span></div>
${body}
</body>
</html>`;
}

function brandHeader(siteName) {
  return `<header class="share-top"><a class="share-brand" href="/"><span class="share-logo">${BRAND_LOGO}</span><span>${esc(siteName)}</span></a><span class="share-pill">${svgIcon("shield")} 安全分享</span></header>`;
}

function kindToIcon(pk) {
  if (pk === "heic" || pk === "tiff") return "image";
  if (pk === "docx") return "doc";
  if (pk === "sheet" || pk === "csv") return "sheet";
  if (pk === "pptx") return "ppt";
  if (pk === "zip") return "archive";
  if (pk === "epub") return "book";
  if (pk === "markdown" || pk === "text" || pk === "json") return "code";
  if (pk === "none") return "file";
  return pk;
}

export function shareStatusPage({ siteName, icon = "ghost", title, message, code = "" }) {
  const body = `
${brandHeader(siteName)}
<main class="share-center">
  <section class="share-card status-card">
    <div class="status-icon">${svgIcon(icon)}</div>
    <h1>${esc(title)}</h1>
    <p>${esc(message)}</p>
    ${code ? `<span class="status-code">${esc(code)}</span>` : ""}
  </section>
</main>
<footer class="share-footer">${esc(siteName)} · 文件分享</footer>`;
  return docShell({ title: `${title} · ${siteName}`, body });
}

export function sharePasswordPage({ siteName, share, fileName, fileSize, metaText = "", tipText = "", wrong = false, next = "", tooMany = false }) {
  const meta = metaText || `${formatBytes(fileSize)} · 此文件受密码保护`;
  const tip = tipText || "验证通过后即可预览和下载文件";
  const body = `
${brandHeader(siteName)}
<main class="share-center">
  <section class="share-card pw-card">
    <div class="pw-file">
      <span class="pw-lock">${svgIcon("lock")}</span>
      <div>
        <div class="pw-name">${esc(fileName)}</div>
        <div class="pw-meta">${esc(meta)}</div>
      </div>
    </div>
    <h1>请输入分享密码</h1>
    <p class="pw-tip">${esc(tip)}</p>
    ${wrong ? `<div class="pw-error">${tooMany ? "尝试次数过多，请 10 分钟后再试" : "密码不正确，请重新输入"}</div>` : ""}
    <form method="post" action="/f/${esc(share.id)}/unlock" class="pw-form" autocomplete="off">
      <input type="hidden" name="next" value="${esc(next)}">
      <input class="pw-input" type="password" name="password" placeholder="输入分享密码" maxlength="64" required autofocus ${tooMany ? "disabled" : ""}>
      <button class="btn-primary" type="submit">验证并查看</button>
    </form>
  </section>
</main>
<footer class="share-footer">${esc(siteName)} · 受密码保护的分享</footer>`;
  return docShell({ title: `密码验证 · ${fileName}`, body });
}

export function sharePage({ siteName, share, file, ownerName, baseUrl, isAdminOwner = false }) {
  const pk = previewKind(file.name, file.mime);
  const icon = kindToIcon(pk);
  const rawUrl = `/f/${share.id}/raw`;
  const downloadUrl = `/f/${share.id}/download`;
  const previewLimit = 50 * 1024 * 1024;
  const canPreview = pk !== "none" && Number(file.size) <= previewLimit;
  const ext = (file.name.includes(".") ? file.name.split(".").pop() : "").toUpperCase().slice(0, 5) || "FILE";
  const dateStr = new Date(file.created_at).toLocaleString("zh-CN", { hour12: false, year: "numeric", month: "2-digit", day: "2-digit" });
  const expiresChip = share.expires_at
    ? `<span class="chip">${svgIcon("clock")} ${esc(new Date(share.expires_at).toLocaleString("zh-CN", { hour12: false }))} 到期</span>` : "";
  const limitChip = share.max_downloads
    ? `<span class="chip">${svgIcon("download")} 限 ${share.max_downloads} 次下载 · 已用 ${share.download_count} 次</span>` : "";
  const lockChip = share.password_hash ? `<span class="chip">${svgIcon("lock")} 密码保护</span>` : "";

  const ogImage = !share.password_hash && pk === "image"
    ? `<meta property="og:image" content="${esc(baseUrl + rawUrl)}">` : "";
  const head = `
<meta property="og:title" content="${esc(file.name)}">
<meta property="og:description" content="${formatBytes(file.size)} · 来自 ${esc(siteName)} 的文件分享">
<meta property="og:type" content="website">
${ogImage}`;

  const previewBlock = canPreview
    ? `<div class="share-preview-wrap"><div id="preview" class="share-preview"></div></div>`
    : pk === "none"
      ? `<div class="share-noPreview"><span class="np-icon">${svgIcon(icon)}</span><div><strong>${esc(ext)} 文件</strong><p>该类型暂不支持在线预览，下载后即可查看</p></div></div>`
      : `<div class="share-noPreview"><span class="np-icon">${svgIcon(icon)}</span><div><strong>文件较大（${formatBytes(file.size)}）</strong><p>为保证流畅体验，已关闭在线预览，请直接下载查看</p></div></div>`;

  const body = `
${brandHeader(siteName)}
<main class="share-wrap">
  <section class="share-card main-card">
    <div class="share-head">
      <div class="file-avatar avatar-${icon}">${svgIcon(icon)}<span>${esc(ext)}</span></div>
      <div class="share-title">
        <h1 title="${esc(file.name)}">${esc(file.name)}</h1>
        <p><strong>${formatBytes(file.size)}</strong><span class="dot">·</span>${esc(dateStr)} 上传<span class="dot">·</span>由 ${esc(ownerName)} 分享</p>
        <div class="chips">${lockChip}${expiresChip}${limitChip}</div>
      </div>
    </div>
    ${previewBlock}
    <div class="share-actions">
      <a class="btn-primary btn-download" href="${downloadUrl}">${svgIcon("download")} 下载文件</a>
      <button class="btn-ghost" type="button" id="copy-link-btn">${svgIcon("link")} 复制链接</button>
    </div>
    <p class="share-hint">${share.password_hash ? "已通过密码验证 · " : ""}链接由分享者创建，请勿提交个人敏感信息</p>
  </section>
  <footer class="share-footer">由 <strong>${esc(siteName)}</strong> 提供文件分享服务</footer>
</main>
<script src="/static/preview.js?v=${VERSION}"></script>
<script id="share-config" type="application/json">${JSON.stringify({
    kind: pk, name: file.name, mime: file.mime, size: Number(file.size), rawUrl, downloadUrl,
  }).replace(/</g, "\\u003c")}</script>
<script src="/static/share.js?v=${VERSION}"></script>`;

  return docShell({ title: `${file.name} · ${siteName}`, desc: `${file.name}（${formatBytes(file.size)}）`, head, body, noindex: !!share.password_hash });
}

export function shareFolderPage({ siteName, share, folder, path = [], folders = [], files = [], ownerName }) {
  const rootUrl = `/f/${share.id}`;
  const expiresChip = share.expires_at
    ? `<span class="chip">${svgIcon("clock")} ${esc(new Date(share.expires_at).toLocaleString("zh-CN", { hour12: false }))} 到期</span>` : "";
  const limitChip = share.max_downloads
    ? `<span class="chip">${svgIcon("download")} 限 ${share.max_downloads} 次下载 · 已用 ${share.download_count} 次</span>` : "";
  const lockChip = share.password_hash ? `<span class="chip">${svgIcon("lock")} 密码保护</span>` : "";
  const crumbs = path.length > 1
    ? `<nav class="fshare-crumbs" aria-label="文件夹路径"><a href="${rootUrl}">${svgIcon("folder")}<span>${esc(path[0].name)}</span></a>` +
      path.slice(1).map((p, i) => `<span class="sep">${svgIcon("chevronRight")}</span>` +
        (i === path.length - 2 ? `<span class="cur">${esc(p.name)}</span>` : `<a href="${rootUrl}?folder=${encodeURIComponent(p.id)}">${esc(p.name)}</a>`)).join("") +
      "</nav>"
    : "";

  const folderRows = folders.map((fo) => `<div class="fshare-row fshare-folder-row">` +
    `<label class="fshare-check" title="选择整个文件夹"><input type="checkbox" class="fshare-cb" value="${esc(fo.id)}" data-kind="folder" aria-label="选择 ${esc(fo.name)}"></label>` +
    `<a class="fshare-link" href="${rootUrl}?folder=${encodeURIComponent(fo.id)}">` +
    `<span class="fshare-ico folder">${svgIcon("folder")}</span>` +
    `<span class="fshare-main"><span class="fshare-name">${esc(fo.name)}</span><span class="fshare-meta">${Number(fo.file_count || 0)} 个文件</span></span>` +
    `<span class="fshare-go">${svgIcon("chevronRight")}</span></a></div>`).join("");

  const fileRows = files.map((f) => {
    const pk = previewKind(f.name, f.mime);
    const icon = kindToIcon(pk);
    const ext = (f.name.includes(".") ? f.name.split(".").pop() : "").toUpperCase().slice(0, 5) || "FILE";
    const dateStr = new Date(f.updated_at || f.created_at).toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
    return `<div class="fshare-row">` +
      `<label class="fshare-check" title="选择"><input type="checkbox" class="fshare-cb" value="${esc(f.id)}" data-kind="file" aria-label="选择 ${esc(f.name)}"></label>` +
      `<span class="fshare-ico">${svgIcon(icon)}</span>` +
      `<span class="fshare-main"><span class="fshare-name" title="${esc(f.name)}">${esc(f.name)}</span><span class="fshare-meta">${formatBytes(f.size)} · ${esc(ext)} · ${esc(dateStr)}</span></span>` +
      `<a class="fshare-dl" href="${rootUrl}/file/${encodeURIComponent(f.id)}/download" aria-label="下载 ${esc(f.name)}">${svgIcon("download")}<span>下载</span></a></div>`;
  }).join("");

  const hasItems = !!(folders.length || files.length);
  const toolbar = hasItems
    ? `<div class="fshare-toolbar">` +
      `<label class="fshare-check"><input type="checkbox" id="fshare-all"><span>全选</span></label>` +
      `<span class="fshare-selnum" id="fshare-selnum">可多选下载</span>` +
      `<button type="button" class="btn-primary fshare-dlbtn" id="fshare-dlbtn" disabled>下载所选</button></div>`
    : "";
  const empty = !hasItems
    ? `<div class="fshare-empty">${svgIcon("folder")}<p>这个文件夹里还没有文件</p></div>` : "";
  const list = hasItems ? `<div class="fshare-list" data-token="${esc(share.id)}">${folderRows}${fileRows}</div>` : empty;

  const head = `
<meta property="og:title" content="${esc(folder.name)}">
<meta property="og:description" content="${files.length} 个文件 · 来自 ${esc(siteName)} 的文件夹分享">
<meta property="og:type" content="website">`;

  const body = `
${brandHeader(siteName)}
<main class="share-wrap">
  <section class="share-card main-card">
    <div class="share-head">
      <div class="file-avatar avatar-folder">${svgIcon("folder")}</div>
      <div class="share-title">
        <h1 title="${esc(folder.name)}">${esc(folder.name)}</h1>
        <p><strong>${files.length} 个文件</strong>${folders.length ? `<span class="dot">·</span>${folders.length} 个文件夹` : ""}<span class="dot">·</span>由 ${esc(ownerName)} 分享</p>
        <div class="chips">${lockChip}${expiresChip}${limitChip}</div>
      </div>
    </div>
    ${crumbs}
    ${toolbar}
    ${list}
    <div class="share-actions fshare-actions">
      <button class="btn-ghost" type="button" id="copy-link-btn">${svgIcon("link")} 复制链接</button>
    </div>
    <p class="share-hint">${share.password_hash ? "已通过密码验证 · " : ""}勾选文件或文件夹后点「下载所选」，多个项目自动打包为 ZIP · 内容实时同步</p>
  </section>
  <footer class="share-footer">由 <strong>${esc(siteName)}</strong> 提供文件分享服务</footer>
</main>
<script src="/static/share.js?v=${VERSION}"></script>`;

  return docShell({ title: `${folder.name} · ${siteName}`, desc: `${folder.name}（文件夹分享）`, head, body, noindex: !!share.password_hash });
}