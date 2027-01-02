/* ============================================================
   OmniShare · 前端单页应用（原生 JS，无构建步骤）
   ============================================================ */
(function () {
  "use strict";

  // ---------- 图标 ----------
  const ICONS = {
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    shield: '<path d="M12 2l8 3.5V11c0 5-3.3 8.7-8 11-4.7-2.3-8-6-8-11V5.5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM21 14v3M14 21h3M21 21h.01"/>',
    more: '<circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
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
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8z"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    rotate: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    chevronLeft: '<path d="M15 18l-6-6 6-6"/>',
    chevronRight: '<path d="M9 18l6-6-6-6"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L20 3M15 8l3 3M18 5l2 2"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    harddrive: '<rect x="2" y="14" width="20" height="6" rx="2"/><path d="M4.5 14L7 4h10l2.5 10M6 17h.01M10 17h.01"/>',
    alertTriangle: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.3L3 16M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M3 21v-5h5M21 3v5h-5"/>',
    move: '<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>',
  };
  function icon(name, cls) {
    return '<svg class="ico ' + (cls || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.file) + "</svg>";
  }
  const LOGO_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="lg' + Math.random().toString(36).slice(2, 7) + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset=".55" stop-color="#22d3ee"/><stop offset="1" stop-color="#34d399"/></linearGradient></defs><rect x="2" y="2" width="44" height="44" rx="13" fill="url(#lg)"/><path d="M15 25.5l9-9 9 9M24 16.5v17" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 32.5h18" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity=".7"/></svg>';
  // 简单修正：让上面的渐变 id 唯一且被引用（用同一 id 不生效时不影响整体外观，占位渐变即可）
  function logoSvg() {
    const id = "lg" + Math.random().toString(36).slice(2, 8);
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset=".55" stop-color="#22d3ee"/><stop offset="1" stop-color="#34d399"/></linearGradient></defs><rect x="2" y="2" width="44" height="44" rx="13" fill="url(#' + id + ')"/><path d="M15 25.5l9-9 9 9M24 16.5v17" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 32.5h18" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity=".7"/></svg>';
  }

  // ---------- 基础工具 ----------
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function fmtSize(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    if (n < 1073741824) return (n / 1048576).toFixed(1) + " MB";
    if (n < 1099511627776) return (n / 1073741824).toFixed(2) + " GB";
    return (n / 1099511627776).toFixed(2) + " TB";
  }
  const pad2 = (n) => (n < 10 ? "0" + n : "" + n);
  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso); if (isNaN(d.getTime())) return "";
    const now = new Date();
    return (d.getFullYear() === now.getFullYear() ? "" : d.getFullYear() + "/") + pad2(d.getMonth() + 1) + "/" + pad2(d.getDate());
  }
  function fmtDateTime(iso) {
    if (!iso) return "";
    const d = new Date(iso); if (isNaN(d.getTime())) return "";
    return fmtDate(iso) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }
  function fmtDuration(sec) {
    sec = Math.max(0, Math.ceil(sec));
    if (sec < 60) return sec + " 秒";
    if (sec < 3600) return Math.floor(sec / 60) + " 分 " + (sec % 60) + " 秒";
    return Math.floor(sec / 3600) + " 小时 " + Math.floor((sec % 3600) / 60) + " 分";
  }
  function initialOf(name) { return String(name || "?").trim().charAt(0).toUpperCase() || "?"; }
  function debounce(fn, ms) { let t = null; return function () { const args = arguments, ctx = this; clearTimeout(t); t = setTimeout(() => fn.apply(ctx, args), ms); }; }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function randomPassword() {
    const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const buf = new Uint8Array(8); crypto.getRandomValues(buf);
    let out = ""; for (let i = 0; i < 8; i++) out += chars[buf[i] % chars.length];
    return out;
  }
  // ---------- 全局状态 ----------
  const S = {
    me: null, site: { name: "OmniShare", allowRegistration: false, inviteRequired: false, trashRetentionDays: 30 },
    view: "files", authMode: "login", themePref: "dark",
    files: [], folders: [], folderPath: [], currentFolder: null, folderId: null,
    total: 0, page: 1, pageSize: 24, pages: 1,
    query: { q: "", kind: "all", sort: "created", order: "desc" },
    selection: new Set(),
    layout: localStorage.getItem("os_layout") || "grid",
    stats: null, shares: [],
    tokens: null, newToken: null,
    adminTab: "users", adminUsers: null, adminSettings: null, adminOverview: null, adminAudit: null, adminAuditPage: 1,
  };

  const KIND_FILTERS = [
    { key: "all", label: "全部" }, { key: "image", label: "图片" }, { key: "video", label: "视频" }, { key: "audio", label: "音频" },
    { key: "doc", label: "文档" }, { key: "archive", label: "压缩包" }, { key: "code", label: "代码" }, { key: "other", label: "其他" },
  ];
  const SORT_OPTIONS = [
    { key: "created", label: "最新上传" }, { key: "updated", label: "最近更新" }, { key: "name", label: "按名称" },
    { key: "size", label: "按大小" }, { key: "downloads", label: "按下载次数" },
  ];
  const VIEW_META = {
    files: ["全部文件", "你的文件空间"], starred: ["我的收藏", "星标文件，一键直达"], trash: ["回收站", "删除的文件可以在这里恢复"],
    shares: ["分享链接", "管理你创建的全部分享"], admin: ["管理后台", "用户、站点设置与运行数据"], settings: ["设置", "个人资料、安全与开发者选项"],
  };
  const AUTH_FEATURES = [
    { icon: "upload", text: "大文件分块上传，断网、关页面都能续传" },
    { icon: "eye", text: "图片 / 视频 / Office / EPUB 等 15+ 格式在线预览" },
    { icon: "link", text: "分享密码、有效期、下载次数限制，随时停用" },
    { icon: "shield", text: "多用户空间、配额与管理员后台" },
    { icon: "archive", text: "回收站、批量 ZIP 下载、开放 API 令牌" },
  ];

  // ---------- API 封装 ----------
  async function api(method, url, body, opts) {
    opts = opts || {};
    const headers = {};
    let payload;
    if (body !== undefined && body !== null) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
    let res;
    try { res = await fetch(url, { method: method, headers: headers, body: payload, credentials: "same-origin" }); }
    catch (e) { throw new Error("网络连接失败，请检查网络或服务状态"); }
    let data = null;
    const ct = res.headers.get("content-type") || "";
    if (ct.indexOf("application/json") >= 0) { try { data = await res.json(); } catch (e) {} }
    if (!res.ok) {
      if (res.status === 401 && opts.authRedirect !== false) handleSessionExpired();
      const err = new Error((data && data.error) || "请求失败（HTTP " + res.status + "）");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // ---------- Toast / 复制 ----------
  function toast(text, type, ms) {
    type = type || "ok"; ms = ms || 2800;
    const root = $("#toast-root"); if (!root) return;
    const el = document.createElement("div");
    el.className = "toast " + type;
    el.innerHTML = icon(type === "error" ? "alertTriangle" : type === "info" ? "info" : "check") + "<span>" + esc(text) + "</span>";
    root.appendChild(el);
    while (root.children.length > 4) root.firstElementChild.remove();
    setTimeout(() => { el.style.opacity = "0"; el.style.transform = "translateY(-6px)"; el.style.transition = "all .2s ease"; setTimeout(() => el.remove(), 230); }, ms);
  }
  function fallbackCopy(text, cb) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
    document.body.appendChild(ta); ta.focus(); ta.select();
    try { document.execCommand("copy"); cb(); } catch (e) { toast("复制失败，请手动复制", "error"); }
    ta.remove();
  }
  function copyToClipboard(text, okMsg) {
    const done = () => toast(okMsg || "已复制到剪贴板", "ok");
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    else fallbackCopy(text, done);
  }

  // ---------- 主题 ----------
  function resolveTheme(pref) {
    if (pref === "auto") return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    return pref === "light" ? "light" : "dark";
  }
  function applyTheme() {
    document.documentElement.dataset.theme = resolveTheme(S.themePref);
    updateThemeBtn();
  }
  function setThemePref(pref) {
    S.themePref = pref; localStorage.setItem("os_theme", pref);
    applyTheme();
    $$(".theme-opt").forEach((b) => b.classList.toggle("active", b.dataset.theme === pref));
  }
  function updateThemeBtn() {
    const btn = $("#theme-btn"); if (!btn) return;
    const resolved = resolveTheme(S.themePref);
    btn.innerHTML = icon(resolved === "dark" ? "sun" : "moon");
    btn.title = resolved === "dark" ? "切换到浅色主题" : "切换到深色主题";
  }
  function toggleTheme() { setThemePref(resolveTheme(S.themePref) === "dark" ? "light" : "dark"); }

  // ---------- 弹窗管理 ----------
  const MODALS = [];
  let panelRenderPending = false;
  let modalLockY = 0;
  let modalHistPushed = false;
  let modalBackFromClose = false;
  function pushModalHistory() {
    if (modalHistPushed) return;
    try { history.pushState({ osModal: 1 }, ""); modalHistPushed = true; } catch (e) {}
  }
  // 手机返回手势 / 返回键：有关着的弹窗时先关弹窗，而不是退出页面
  window.addEventListener("popstate", () => {
    if (modalBackFromClose) { modalBackFromClose = false; return; }
    if (!MODALS.length) return;
    modalHistPushed = false; // 当前这条历史记录已被返回消耗
    closeTopModal();
    if (MODALS.length) pushModalHistory();
  });
  function syncModalState() {
    const root = document.documentElement;
    const anyOpen = MODALS.length > 0;
    const locked = root.classList.contains("modal-open");
    if (anyOpen && !locked) {
      // 锁住背景滚动：记住当前滚动位置，解锁后恢复
      modalLockY = window.scrollY || root.scrollTop || 0;
      root.classList.add("modal-open");
      document.body.style.top = -modalLockY + "px";
    } else if (!anyOpen && locked) {
      root.classList.remove("modal-open");
      document.body.style.top = "";
      window.scrollTo(0, modalLockY);
    }
    if (anyOpen) {
      pushModalHistory();
    } else {
      if (modalHistPushed) { modalHistPushed = false; modalBackFromClose = true; try { history.back(); } catch (e) { modalBackFromClose = false; } }
      // 弹窗期间冻结的后台刷新：关闭后补一次，避免预览时页面在后面反复重排/滚动
      if (panelRenderPending) { panelRenderPending = false; renderUploadsPanel(); }
      if (S.pendingRefresh) { S.pendingRefresh = false; refreshAfterMutation(); }
    }
  }
  function openModal(opts) {
    const overlay = document.createElement("div"); overlay.className = "modal-overlay";
    const modal = document.createElement("div");
    modal.className = "modal" + (opts.size ? " modal-" + opts.size : "") + (opts.className ? " " + opts.className : "");
    const head = opts.title !== false
      ? '<div class="modal-head"><h3 class="modal-title">' + esc(opts.title || "") + '</h3><button class="icon-btn" type="button" data-modal-close aria-label="关闭">' + icon("close") + "</button></div>"
      : "";
    modal.innerHTML = head + '<div class="modal-body' + (opts.noPad ? " no-pad" : "") + '"></div>';
    const body = modal.querySelector(".modal-body");
    if (opts.body instanceof Node) body.appendChild(opts.body); else body.innerHTML = opts.body || "";
    overlay.appendChild(modal);
    document.getElementById("modal-root").appendChild(overlay);
    const entry = { overlay: overlay, modal: modal, onClose: opts.onClose || null };
    MODALS.push(entry);
    syncModalState();
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay && opts.closeOnBackdrop !== false) closeModal(entry); });
    overlay.addEventListener("click", (e) => { if (e.target.closest("[data-modal-close]")) closeModal(entry); });
    if (opts.onMount) { try { opts.onMount(modal, entry); } catch (err) { console.error(err); } }
    const first = modal.querySelector("input:not([type=hidden]):not([disabled]), select, textarea");
    if (first) setTimeout(() => { try { first.focus(); } catch (e) {} }, 80);
    return entry;
  }
  function closeModal(entry) {
    const i = MODALS.indexOf(entry); if (i < 0) return;
    MODALS.splice(i, 1); entry.overlay.remove();
    if (entry.onClose) { try { entry.onClose(); } catch (err) { console.error(err); } }
    syncModalState();
  }
  function closeAllModals() { while (MODALS.length) closeModal(MODALS[MODALS.length - 1]); }
  function closeTopModal() { if (MODALS.length) closeModal(MODALS[MODALS.length - 1]); }
  function confirmDialog(opts) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (settled) return; settled = true; resolve(v); };
      const entry = openModal({
        title: opts.title || "请确认",
        body: '<div style="font-size:13.5px;line-height:1.8;color:var(--muted);margin-bottom:18px;word-break:break-word">' + (opts.message || "") + "</div>" +
          '<div style="display:flex;justify-content:flex-end;gap:8px"><button class="btn" type="button" data-x="no">' + esc(opts.cancelText || "取消") + '</button><button class="btn ' + (opts.danger ? "btn-danger" : "btn-primary") + '" type="button" data-x="yes">' + esc(opts.confirmText || "确认") + "</button></div>",
        onClose: () => done(false),
      });
      entry.overlay.querySelector('[data-x="no"]').addEventListener("click", () => { done(false); closeModal(entry); });
      entry.overlay.querySelector('[data-x="yes"]').addEventListener("click", () => { done(true); closeModal(entry); });
    });
  }

  // ---------- 上下文菜单 ----------
  let activeMenu = null;
  function closeMenu() { if (activeMenu) { activeMenu.remove(); activeMenu = null; } }
  function openMenu(anchor, items) {
    closeMenu();
    const menu = document.createElement("div"); menu.className = "ctx-menu";
    menu.innerHTML = items.map((it, i) => it.sep ? '<div class="ctx-sep"></div>' : '<button type="button" class="ctx-item' + (it.danger ? " danger" : "") + '" data-i="' + i + '">' + icon(it.icon || "chevronRight") + "<span>" + esc(it.label) + "</span></button>").join("");
    document.body.appendChild(menu);
    const r = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    let left = Math.max(10, Math.min(r.right - mw, window.innerWidth - mw - 10));
    let top = r.bottom + 6; if (top + mh > window.innerHeight - 10) top = Math.max(10, r.top - mh - 6);
    menu.style.left = left + "px"; menu.style.top = top + "px";
    menu.addEventListener("click", (e) => {
      const b = e.target.closest(".ctx-item"); if (!b) return;
      const it = items[Number(b.dataset.i)]; closeMenu();
      if (it && it.onClick) { try { const p = it.onClick(); if (p && p.catch) p.catch((err) => toast(err.message, "error")); } catch (err) { toast(err.message, "error"); } }
    });
    activeMenu = menu;
  }

  // ---------- 文件类型视觉映射 ----------
  const PREVIEW_LABELS = { image: "图片", heic: "HEIC 图片", tiff: "TIFF 图片", video: "视频", audio: "音频", pdf: "PDF 文档", docx: "Word 文档", sheet: "电子表格", csv: "CSV 表格", pptx: "演示文稿", markdown: "Markdown 文档", json: "JSON 文件", text: "代码 / 文本", zip: "ZIP 压缩包", epub: "EPUB 电子书", none: "文件" };
  const VISUAL_MAP = {
    image: { icon: "image", thumbClass: "thumb-image" }, heic: { icon: "image", thumbClass: "thumb-image" }, tiff: { icon: "image", thumbClass: "thumb-image" },
    video: { icon: "video", thumbClass: "thumb-video" }, audio: { icon: "audio", thumbClass: "thumb-audio" }, pdf: { icon: "pdf", thumbClass: "thumb-pdf" },
    docx: { icon: "doc", thumbClass: "thumb-doc" }, markdown: { icon: "doc", thumbClass: "thumb-doc" }, sheet: { icon: "sheet", thumbClass: "thumb-sheet" },
    csv: { icon: "sheet", thumbClass: "thumb-sheet" }, pptx: { icon: "ppt", thumbClass: "thumb-ppt" }, zip: { icon: "archive", thumbClass: "thumb-archive" },
    epub: { icon: "book", thumbClass: "thumb-book" }, json: { icon: "code", thumbClass: "thumb-code" }, text: { icon: "code", thumbClass: "thumb-code" },
  };
  function fileVisual(f) {
    const pk = f.previewKind || (window.OmniPreview ? window.OmniPreview.previewKind(f.name, f.mime || "") : "none");
    const v = VISUAL_MAP[pk] || { icon: "file", thumbClass: "thumb-file" };
    const ext = (f.name.indexOf(".") > 0 ? f.name.split(".").pop() : "").toUpperCase().slice(0, 4) || "FILE";
    return { icon: v.icon, thumbClass: v.thumbClass, pk: pk, ext: ext };
  }
  function kindLabel(f) { return PREVIEW_LABELS[f.previewKind] || PREVIEW_LABELS[(fileVisual(f)).pk] || "文件"; }

  // ============================================================
  // 认证
  // ============================================================
  function showAuth(mode) {
    S.authMode = mode || "login";
    closeAllModals(); closeMenu();
    $("#app-shell").hidden = true; $("#auth-screen").hidden = false;
    $("#auth-logo").innerHTML = logoSvg();
    $("#auth-site-name").textContent = S.site.name || "OmniShare";
    $("#auth-year").textContent = String(new Date().getFullYear());
    $("#auth-features").innerHTML = AUTH_FEATURES.map((f) => '<li><span class="feat-ico">' + icon(f.icon) + "</span>" + esc(f.text) + "</li>").join("");
    renderAuthCard(S.authMode);
    document.title = (S.site.name || "OmniShare") + " · " + (S.authMode === "setup" ? "初始化" : S.authMode === "register" ? "注册" : "登录");
  }
  function renderAuthCard(mode) {
    const card = $("#auth-card");
    let html = "";
    if (mode === "setup") {
      html = '<h2>初始化站点</h2><p class="auth-sub">创建第一个管理员账号，所有数据都保存在你自己的服务器上。</p>' +
        '<form id="auth-form" autocomplete="off">' +
        '<div class="field"><label>管理员用户名</label><input class="input" name="username" maxlength="24" placeholder="2–24 位，中文 / 字母 / 数字" required autofocus></div>' +
        '<div class="field-row"><div class="field"><label>显示名称</label><input class="input" name="displayName" maxlength="40" placeholder="可选"></div>' +
        '<div class="field"><label>站点名称</label><input class="input" name="siteName" maxlength="40" value="' + esc(S.site.name || "OmniShare") + '" placeholder="OmniShare"></div></div>' +
        '<div class="field"><label>设置密码</label><input class="input" name="password" type="password" minlength="6" placeholder="至少 6 位" required></div>' +
        '<div class="field"><label>确认密码</label><input class="input" name="confirm" type="password" minlength="6" placeholder="再输入一次" required></div>' +
        '<div class="form-error" id="auth-error" hidden></div>' +
        '<button class="btn btn-primary auth-submit" type="submit">创建管理员账号并进入</button></form>';
    } else if (mode === "register") {
      html = '<button class="auth-back" type="button" data-auth-back>' + icon("chevronLeft") + " 返回登录</button><h2>创建账号</h2><p class=\"auth-sub\">注册后即可拥有自己的文件空间" + (S.site.inviteRequired ? "（需要邀请码）" : "") + "。</p>" +
        '<form id="auth-form" autocomplete="off">' +
        '<div class="field"><label>用户名</label><input class="input" name="username" maxlength="24" placeholder="2–24 位，中文 / 字母 / 数字" required autofocus></div>' +
        '<div class="field"><label>显示名称</label><input class="input" name="displayName" maxlength="40" placeholder="可选"></div>' +
        (S.site.inviteRequired ? '<div class="field"><label>邀请码</label><input class="input" name="inviteCode" maxlength="32" placeholder="请输入管理员提供的邀请码" required></div>' : "") +
        '<div class="field-row"><div class="field"><label>密码</label><input class="input" name="password" type="password" minlength="6" placeholder="至少 6 位" required></div><div class="field"><label>确认密码</label><input class="input" name="confirm" type="password" minlength="6" required></div></div>' +
        '<div class="form-error" id="auth-error" hidden></div>' +
        '<button class="btn btn-primary auth-submit" type="submit">注册并登录</button></form>' +
        '<p class="auth-switch">已有账号？<a href="#" data-auth-switch="login">直接登录</a></p>';
    } else {
      html = '<h2>欢迎回来</h2><p class="auth-sub">登录以管理你的文件与分享链接。</p>' +
        '<form id="auth-form" autocomplete="on">' +
        '<div class="field"><label>用户名</label><input class="input" name="username" autocomplete="username" required autofocus></div>' +
        '<div class="field"><label>密码</label><input class="input" name="password" type="password" autocomplete="current-password" required></div>' +
        '<div class="form-error" id="auth-error" hidden></div>' +
        '<button class="btn btn-primary auth-submit" type="submit">登 录</button></form>' +
        (S.site.allowRegistration ? '<p class="auth-switch">还没有账号？<a href="#" data-auth-switch="register">创建账号</a></p>' : "");
    }
    card.innerHTML = html;
    const form = card.querySelector("#auth-form");
    form.addEventListener("submit", onAuthSubmit);
    card.querySelectorAll("[data-auth-switch]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); showAuth(a.dataset.authSwitch); }));
    const back = card.querySelector("[data-auth-back]"); if (back) back.addEventListener("click", () => showAuth("login"));
  }
  async function onAuthSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget, mode = S.authMode;
    const fd = new FormData(form);
    const errEl = form.querySelector("#auth-error");
    errEl.hidden = true;
    const showErr = (m) => { errEl.textContent = m; errEl.hidden = false; };
    const username = String(fd.get("username") || "").trim();
    const password = String(fd.get("password") || "");
    const confirm = String(fd.get("confirm") || "");
    if (mode !== "login") {
      if (password !== confirm) return showErr("两次输入的密码不一致");
      if (password.length < 6) return showErr("密码至少 6 位");
    }
    const btn = form.querySelector('button[type="submit"]'); btn.disabled = true;
    try {
      let res;
      if (mode === "setup") res = await api("POST", "/api/auth/setup", { username: username, password: password, displayName: String(fd.get("displayName") || "").trim(), siteName: String(fd.get("siteName") || "").trim() }, { authRedirect: false });
      else if (mode === "register") res = await api("POST", "/api/auth/register", { username: username, password: password, displayName: String(fd.get("displayName") || "").trim(), inviteCode: String(fd.get("inviteCode") || "").trim() }, { authRedirect: false });
      else res = await api("POST", "/api/auth/login", { username: username, password: password }, { authRedirect: false });
      S.me = res.user; S.site = res.site || S.site;
      history.replaceState(null, "", "#/files");
      toast(mode === "setup" ? "站点初始化完成，欢迎使用！" : "欢迎，" + (S.me.displayName || S.me.username), "ok");
      enterApp();
    } catch (err) { showErr(err.message || "操作失败"); btn.disabled = false; }
  }
  function handleSessionExpired() {
    if (!S.me) return;
    S.me = null; closeAllModals(); closeMenu();
    showAuth("login");
    toast("登录状态已失效，请重新登录", "error");
  }
  async function doLogout() {
    try { await api("POST", "/api/auth/logout", null, { authRedirect: false }); } catch (e) {}
    S.me = null; S.files = []; S.folders = []; S.folderPath = []; S.currentFolder = null; S.folderId = null; S.stats = null; S.shares = []; S.tokens = null; S.newToken = null;
    UM.entries.length = 0; closeAllModals(); closeMenu();
    showAuth("login");
  }
  function enterApp() {
    $("#auth-screen").hidden = true; $("#app-shell").hidden = false;
    document.title = (S.site.name || "OmniShare") + " · 文件分享";
    S.page = 1; S.selection.clear(); S.stats = null;
    renderSidebar();
    route();
  }

  // ============================================================
  // 侧边栏
  // ============================================================
  function updateNavActive() {
    $$("#side-nav .nav-item").forEach((a) => a.classList.toggle("active", a.dataset.view === S.view));
  }
  function renderSidebar() {
    if (!S.me) return;
    const me = S.me;
    $("#side-logo").innerHTML = logoSvg();
    $("#side-site-name").textContent = S.site.name || "OmniShare";
    const items = [{ view: "files", label: "全部文件", icon: "folder" }, { view: "starred", label: "我的收藏", icon: "star" }, { view: "shares", label: "分享链接", icon: "link" }, { view: "trash", label: "回收站", icon: "trash" }];
    if (me.isAdmin) items.push({ view: "admin", label: "管理后台", icon: "shield" });
    items.push({ view: "settings", label: "设置", icon: "settings" });
    $("#side-nav").innerHTML = items.map((it) => (it.view === "settings" ? '<div class="nav-sep"></div>' : "") +
      '<a class="nav-item' + (S.view === it.view ? " active" : "") + '" href="#/' + it.view + '" data-view="' + it.view + '">' + icon(it.icon) + "<span>" + it.label + "</span></a>").join("");

    const used = Number(me.usedBytes) || 0;
    const quota = Number(me.quotaBytes) || 0;
    const pct = quota > 0 ? Math.min(100, (used / quota) * 100) : 0;
    $("#quota-card").innerHTML = '<div class="quota-top"><span>存储空间</span><strong>' + (quota > 0 ? Math.round(pct) + "%" : "不限") + '</strong></div>' +
      '<div class="quota-bar"><i class="' + (pct > 90 ? "warn" : "") + '" style="width:' + (quota > 0 ? pct.toFixed(1) : 0) + '%"></i></div>' +
      '<div class="quota-text">' + fmtSize(used) + " / " + (quota > 0 ? fmtSize(quota) : "不限制") + "</div>";

    $("#user-card").innerHTML = '<div class="avatar">' + esc(initialOf(me.displayName || me.username)) + "</div>" +
      '<div class="user-info"><div class="user-name">' + esc(me.displayName || me.username) + (me.isAdmin ? '<span class="role-dot">管理员</span>' : "") + "</div>" +
      '<div class="user-sub">@' + esc(me.username) + "</div></div>" +
      '<button class="icon-btn sm" type="button" data-action="logout" title="退出登录">' + icon("logout") + "</button>";
    updateNavActive();
  }
  function openSidebar() { $("#sidebar").classList.add("open"); $("#sidebar-mask").hidden = false; }
  function closeSidebar() { $("#sidebar").classList.remove("open"); $("#sidebar-mask").hidden = true; }

  // ============================================================
  // 路由
  // ============================================================
  function route() {
    if (!S.me) return;
    const segs = (location.hash || "#/files").replace(/^#\/?/, "").split("?")[0].split("/");
    const raw = segs[0] || "files";
    const valid = ["files", "starred", "shares", "trash", "admin", "settings"];
    S.view = valid.indexOf(raw) >= 0 ? raw : "files";
    let fid = null;
    if (S.view === "files" && segs[1]) { try { fid = decodeURIComponent(segs[1]); } catch (e) { fid = segs[1]; } }
    S.folderId = fid && fid !== "root" ? fid : null;
    if (S.view === "admin" && !S.me.isAdmin) {
      toast("需要管理员权限", "error");
      history.replaceState(null, "", "#/files"); S.view = "files";
    }
    closeSidebar(); closeMenu();
    updateNavActive();
    if (S.view === "files" || S.view === "starred" || S.view === "trash") showFilesView();
    else if (S.view === "shares") showSharesView();
    else if (S.view === "settings") showSettingsView();
    else if (S.view === "admin") showAdminView();
  }
  function updateTopbarForView() {
    const meta = VIEW_META[S.view] || VIEW_META.files;
    $("#view-title").textContent = meta[0];
    $("#view-sub").textContent = meta[1];
    const showSearch = S.view === "files" || S.view === "starred" || S.view === "trash";
    $("#search-box").classList.toggle("hidden", !showSearch);
    if (showSearch) $("#search-input").value = S.query.q || "";
  }
  function updateViewSub() {
    if (S.view === "files") {
      if (S.query.q) { $("#view-sub").textContent = "在全部文件中找到 " + S.total + " 个结果"; return; }
      if (S.folderId) {
        $("#view-sub").textContent = S.total + " 个文件" + (S.folders && S.folders.length ? " · " + S.folders.length + " 个文件夹" : "");
        return;
      }
      $("#view-sub").textContent = S.total + " 个文件";
      return;
    }
    if (S.view === "starred" || S.view === "trash") {
      let sub = S.view === "starred" ? S.total + " 个收藏" : S.total + " 个文件";
      if (S.view === "trash") sub += " · 保留 " + (S.site.trashRetentionDays || 30) + " 天";
      $("#view-sub").textContent = sub;
    }
  }
  function setViewLoading(text) {
    $("#view").innerHTML = '<div class="empty"><span class="pv-spinner"></span><p style="margin-top:14px">' + esc(text || "加载中…") + "</p></div>";
  }
  function errorState(msg) {
    return '<div class="empty"><div class="empty-ico">' + icon("alertTriangle") + "</div><h3>加载失败</h3><p>" + esc(msg || "请稍后再试") + '</p><button class="btn" data-action="reload">重新加载</button></div>';
  }

  // ============================================================
  // 文件视图
  // ============================================================
  let filesReqSeq = 0;
  async function showFilesView() {
    const view = S.view;
    S.selection.clear();
    updateTopbarForView();
    $("#view-sub").textContent = VIEW_META[view][1];
    setViewLoading("正在加载文件…");
    if (view === "files") { loadStats(); UM.loadPending(); }
    try { await loadFiles(); } catch (e) { if (S.view === view) $("#view").innerHTML = errorState(e.message); return; }
    if (S.view !== view) return;
    renderFilesView();
  }
  async function loadFiles() {
    const viewParam = S.view === "starred" ? "starred" : S.view === "trash" ? "trash" : "files";
    const p = new URLSearchParams({ view: viewParam, page: String(S.page), pageSize: String(S.pageSize), sort: S.query.sort, order: S.query.order });
    if (S.query.q) p.set("q", S.query.q);
    if (S.query.kind && S.query.kind !== "all") p.set("kind", S.query.kind);
    if (viewParam === "files" && S.folderId) p.set("folder", S.folderId);
    const seq = ++filesReqSeq;
    let data;
    try { data = await api("GET", "/api/files?" + p.toString()); }
    catch (e) {
      if (e.status === 404 && viewParam === "files" && S.folderId) {
        // 当前文件夹已被删除：回到根目录
        S.folderId = null; history.replaceState(null, "", "#/files");
        toast("文件夹不存在或已删除", "error");
        return loadFiles();
      }
      throw e;
    }
    if (seq !== filesReqSeq) return false;
    S.files = data.items; S.total = data.total; S.pages = data.pages;
    S.folders = data.folders || [];
    S.folderPath = data.path || [];
    S.currentFolder = data.currentFolder || null;
    for (const id of Array.from(S.selection)) if (!S.files.some((f) => f.id === id)) S.selection.delete(id);
    return true;
  }
  async function reloadFilesView() { const ok = await loadFiles(); if (ok) renderFilesView(); }
  function findFile(id) { return S.files.find((f) => f.id === id) || null; }
  function findFolder(id) { return (S.folders || []).find((fo) => fo.id === id) || null; }
  function navigateFolder(id) {
    S.selection.clear(); closeMenu();
    S.query.q = ""; S.query.kind = "all"; S.page = 1;
    const si = $("#search-input"); if (si) si.value = "";
    const h = id ? "#/files/" + encodeURIComponent(id) : "#/files";
    if (location.hash === h) { S.folderId = id || null; showFilesView(); }
    else location.hash = h;
  }
  function setLayout(layout) {
    if (layout !== "grid" && layout !== "list") return;
    S.layout = layout; localStorage.setItem("os_layout", layout); renderFilesView();
  }

  function statsHtml() {
    const st = S.stats; if (!st) return "";
    const quota = Number(S.me && S.me.quotaBytes) || 0;
    const cards = [
      { icon: "folder", num: String(st.files), label: "文件总数", sub: "回收站 " + st.trashCount + " 个" },
      { icon: "harddrive", num: fmtSize(st.storageBytes), label: "已用空间", sub: quota > 0 ? "配额 " + fmtSize(quota) : "不限制空间" },
      { icon: "link", num: String(st.shares), label: "有效分享", sub: "共创建 " + st.totalShares + " 条" },
      { icon: "download", num: String(st.downloads), label: "累计下载", sub: "近 7 天 +" + st.downloads7d + " · 访问 " + st.views },
    ];
    const colors = { image: "c-image", video: "c-video", audio: "c-audio", doc: "c-doc", archive: "c-archive", code: "c-code", other: "c-other" };
    const labels = { image: "图片", video: "视频", audio: "音频", doc: "文档", archive: "压缩包", code: "代码", other: "其他" };
    const kinds = (st.kinds || []).filter((k) => k.size > 0);
    const total = kinds.reduce((a, k) => a + k.size, 0);
    let dist = "";
    if (total > 0) {
      const segs = kinds.map((k) => '<i class="' + (colors[k.kind] || "c-other") + '" style="width:' + ((k.size / total) * 100).toFixed(2) + '%" title="' + esc((labels[k.kind] || k.kind) + " " + fmtSize(k.size)) + '"></i>').join("");
      const legend = kinds.map((k) => '<span><b class="' + (colors[k.kind] || "c-other") + '"></b>' + esc(labels[k.kind] || k.kind) + " " + fmtSize(k.size) + "</span>").join("");
      dist = '<div class="dist-card"><span class="dist-title">存储分布</span><div class="dist-bar">' + segs + '</div><div class="dist-legend">' + legend + "</div></div>";
    }
    return '<div class="stats-grid">' + cards.map((c) => '<div class="stat-card"><div class="stat-ico">' + icon(c.icon) + '</div><div style="min-width:0"><div class="stat-num">' + esc(c.num) + '</div><div class="stat-label">' + c.label + '</div><div class="stat-sub">' + esc(c.sub) + "</div></div></div>").join("") + "</div>" + dist;
  }
  async function loadStats() {
    if (S.view !== "files") return;
    try { S.stats = await api("GET", "/api/stats"); } catch (e) { return; }
    updateStatsZone();
  }
  function updateStatsZone() {
    const zone = $("#stats-zone"); if (!zone) return;
    zone.innerHTML = (S.view === "files" && !S.folderId && !S.query.q) ? statsHtml() : "";
  }

  function emptyStateHtml() {
    const searching = !!S.query.q || S.query.kind !== "all";
    if (searching) return '<div class="empty"><div class="empty-ico">' + icon("search") + "</div><h3>没有找到匹配的文件</h3><p>换个关键词或筛选条件试试</p></div>";
    if (S.view === "starred") return '<div class="empty"><div class="empty-ico">' + icon("star") + '</div><h3>还没有收藏的文件</h3><p>点击文件卡片右上角的星标，把重要文件收藏到这里</p><a class="btn btn-primary" href="#/files">去全部文件看看</a></div>';
    if (S.view === "trash") return '<div class="empty"><div class="empty-ico">' + icon("trash") + "</div><h3>回收站是空的</h3><p>删除的文件会先进入回收站，" + (S.site.trashRetentionDays || 30) + " 天内可以随时恢复</p></div>";
    if (S.folderId) return '<div class="empty"><div class="empty-ico">' + icon("folder") + '</div><h3>这个文件夹是空的</h3><p>把文件拖到页面任意位置，或点击下面的按钮上传到这个文件夹。</p><button class="btn btn-primary" type="button" data-action="upload">' + icon("upload") + " 上传文件到这里</button></div>";
    return '<div class="empty"><div class="empty-ico">' + icon("upload") + '</div><h3>还没有文件</h3><p>把文件拖到页面任意位置，或点击下面的按钮开始上传。大文件会自动分块，支持断点续传。</p><button class="btn btn-primary" type="button" data-action="upload">' + icon("upload") + " 上传第一个文件</button></div>";
  }

  // ---------- 文件夹卡片 / 行 / 面包屑 ----------
  function folderCardHtml(fo) {
    const cnt = fo.fileCount != null ? fo.fileCount + " 项" : "文件夹";
    return '<article class="file-card folder-card" data-folder-id="' + fo.id + '">' +
      '<div class="card-thumb folder-thumb">' + icon("folder", "thumb-icon") + '<span class="kind-tag">' + esc(cnt) + "</span></div>" +
      '<div class="card-body"><div class="card-name" title="' + esc(fo.name) + '">' + esc(fo.name) + "</div>" +
      '<div class="card-meta"><span>' + (fo.fileCount != null ? fo.fileCount + " 个文件" : "文件夹") + "</span><span>·</span><span>" + fmtDate(fo.updatedAt || fo.createdAt) + " 修改</span>" +
      (fo.shareCount > 0 ? '<span class="badge">' + fo.shareCount + " 条分享</span>" : "") + "</div></div>" +
      '<div class="card-actions">' +
      '<button class="btn-mini" type="button" data-action="open-folder" data-folder-id="' + fo.id + '">' + icon("folder") + "<span>打开</span></button>" +
      '<button class="btn-mini" type="button" data-action="share-folder" data-folder-id="' + fo.id + '">' + icon("link") + "<span>分享</span></button>" +
      '<button class="btn-mini icon-only" type="button" data-action="folder-menu" data-folder-id="' + fo.id + '" title="更多操作">' + icon("more") + "</button>" +
      "</div></article>";
  }
  function folderRowHtml(fo) {
    return '<div class="file-row folder-row" data-folder-id="' + fo.id + '">' +
      "<span></span>" +
      '<div class="row-thumb folder-thumb">' + icon("folder") + "</div>" +
      '<div style="min-width:0"><div class="row-name" title="' + esc(fo.name) + '">' + esc(fo.name) + '</div><div class="row-sub">文件夹' + (fo.fileCount ? " · " + fo.fileCount + " 个文件" : "") + (fo.shareCount ? " · " + fo.shareCount + " 条分享" : "") + (fo.updatedAt ? " · " + fmtDateTime(fo.updatedAt) + " 修改" : "") + "</div></div>" +
      '<span class="row-cell"></span><span class="row-cell"></span><span class="row-cell"></span>' +
      '<div class="row-actions"><button class="icon-btn" type="button" data-action="share-folder" data-folder-id="' + fo.id + '" title="分享文件夹">' + icon("link") + '</button><button class="icon-btn" type="button" data-action="folder-menu" data-folder-id="' + fo.id + '" title="更多操作">' + icon("more") + "</button></div></div>";
  }
  function crumbsHtml() {
    if (S.view !== "files") return "";
    if (S.query.q) return '<div class="crumb-bar"><span class="crumb-search">' + icon("search") + " 在全部文件中搜索「" + esc(S.query.q) + "」</span></div>";
    const path = S.folderPath || [];
    const parts = ['<a class="crumb' + (path.length ? "" : " current") + '" href="#/files">' + icon("folder") + "<span>全部文件</span></a>"];
    path.forEach((p, i) => {
      parts.push('<span class="crumb-sep">' + icon("chevronRight") + "</span>");
      parts.push(i === path.length - 1
        ? '<span class="crumb current">' + esc(p.name) + "</span>"
        : '<a class="crumb" href="#/files/' + encodeURIComponent(p.id) + '">' + esc(p.name) + "</a>");
    });
    return '<div class="crumb-bar">' +
      (S.folderId ? '<button type="button" class="icon-btn sm crumb-up" data-action="folder-up" title="返回上一级">' + icon("chevronLeft") + "</button>" : "") +
      '<nav class="crumbs">' + parts.join("") + "</nav>" +
      '<button type="button" class="btn btn-sm crumb-new" data-action="new-folder">' + icon("plus") + "<span>新建文件夹</span></button></div>";
  }
  function updateTopbarTitle() {
    if (S.view !== "files") return;
    $("#view-title").textContent = S.query.q ? "搜索" : (S.currentFolder ? S.currentFolder.name : "全部文件");
  }

  function renderFileCard(f) {
    const v = fileVisual(f), sel = S.selection.has(f.id), isTrash = S.view === "trash";
    const thumb = (v.pk === "image" && f.size <= 15 * 1024 * 1024)
      ? '<img class="thumb-img" loading="lazy" src="/api/files/' + f.id + '/raw" alt="">'
      : icon(v.icon, "thumb-icon");
    let actions;
    if (isTrash) {
      actions = '<button class="btn-mini" type="button" data-action="restore" data-id="' + f.id + '">' + icon("rotate") + "<span>恢复</span></button>" +
        '<button class="btn-mini" type="button" data-action="permanent" data-id="' + f.id + '">' + icon("trash") + "<span>彻底删除</span></button>" +
        '<button class="btn-mini icon-only" type="button" data-action="menu" data-id="' + f.id + '">' + icon("more") + "</button>";
    } else {
      actions = (v.pk !== "none" ? '<button class="btn-mini" type="button" data-action="preview" data-id="' + f.id + '">' + icon("eye") + "<span>预览</span></button>" : "") +
        '<button class="btn-mini" type="button" data-action="share" data-id="' + f.id + '">' + icon("link") + "<span>分享</span></button>" +
        '<button class="btn-mini icon-only" type="button" data-action="download" data-id="' + f.id + '" title="下载">' + icon("download") + "</button>" +
        '<button class="btn-mini icon-only" type="button" data-action="menu" data-id="' + f.id + '" title="更多操作">' + icon("more") + "</button>";
    }
    return '<article class="file-card' + (sel ? " selected" : "") + (isTrash ? " is-trash" : "") + '" data-id="' + f.id + '">' +
      '<div class="card-thumb ' + v.thumbClass + '">' + thumb +
      '<label class="card-check" title="选择"><input type="checkbox" data-action="select"' + (sel ? " checked" : "") + "><span></span></label>" +
      '<button class="card-star' + (f.starred ? " on" : "") + '" type="button" data-action="star" data-id="' + f.id + '" title="' + (f.starred ? "取消收藏" : "收藏") + '">' + icon("star") + "</button>" +
      (v.pk !== "none" && !isTrash ? '<button class="thumb-preview" type="button" data-action="preview" data-id="' + f.id + '">预览</button>' : "") +
      '<span class="kind-tag">' + esc(v.ext) + "</span></div>" +
      '<div class="card-body"><div class="card-name" title="' + esc(f.name) + '">' + esc(f.name) + "</div>" +
      '<div class="card-meta"><span>' + fmtSize(f.size) + "</span><span>·</span><span>" + fmtDate(f.createdAt) + "</span>" +
      (f.shareCount > 0 ? '<span class="badge">' + f.shareCount + " 条分享</span>" : "") + "</div></div>" +
      '<div class="card-actions">' + actions + "</div></article>";
  }
  function renderFileRow(f) {
    const v = fileVisual(f), sel = S.selection.has(f.id), isTrash = S.view === "trash";
    const thumb = (v.pk === "image" && f.size <= 15 * 1024 * 1024) ? '<img loading="lazy" src="/api/files/' + f.id + '/raw" alt="">' : icon(v.icon);
    const acts = (isTrash
      ? '<button class="icon-btn hide-sm" type="button" data-action="restore" data-id="' + f.id + '" title="恢复">' + icon("rotate") + '</button><button class="icon-btn hide-sm" type="button" data-action="permanent" data-id="' + f.id + '" title="彻底删除">' + icon("trash") + "</button>"
      : (v.pk !== "none" ? '<button class="icon-btn hide-sm" type="button" data-action="preview" data-id="' + f.id + '" title="预览">' + icon("eye") + "</button>" : "") +
        '<button class="icon-btn hide-sm" type="button" data-action="share" data-id="' + f.id + '" title="分享">' + icon("link") + '</button><button class="icon-btn hide-sm" type="button" data-action="download" data-id="' + f.id + '" title="下载">' + icon("download") + "</button>") +
      '<button class="icon-btn" type="button" data-action="menu" data-id="' + f.id + '" title="更多操作">' + icon("more") + "</button>";
    return '<div class="file-row' + (sel ? " selected" : "") + '" data-id="' + f.id + '">' +
      '<label class="row-check"><input type="checkbox" data-action="select"' + (sel ? " checked" : "") + "><span></span></label>" +
      '<div class="row-thumb ' + v.thumbClass + '">' + thumb + "</div>" +
      '<div style="min-width:0"><div class="row-name" title="' + esc(f.name) + '">' + esc(f.name) + '</div><div class="row-sub">' + esc(v.ext) + " · " + kindLabel(f) + (f.starred ? " · ★ 已收藏" : "") + "</div></div>" +
      '<span class="row-cell">' + fmtSize(f.size) + "</span>" +
      '<span class="row-cell">' + fmtDateTime(f.createdAt) + "</span>" +
      '<span class="row-cell">下载 ' + (f.downloadCount || 0) + " 次</span>" +
      '<div class="row-actions">' + acts + "</div></div>";
  }
  function bulkBarHtml() {
    if (!S.selection.size) return "";
    const n = S.selection.size, trash = S.view === "trash";
    const btns = trash
      ? '<button class="btn btn-sm" type="button" data-action="bulk" data-bulk="restore">' + icon("rotate") + ' 恢复</button><button class="btn btn-sm btn-danger" type="button" data-action="bulk" data-bulk="delete">' + icon("trash") + ' 彻底删除</button><button class="btn btn-sm btn-danger" type="button" data-action="bulk" data-bulk="empty">' + icon("trash") + " 清空回收站</button>"
      : '<button class="btn btn-sm" type="button" data-action="bulk" data-bulk="download">' + icon("download") + ' 打包下载</button><button class="btn btn-sm" type="button" data-action="bulk" data-bulk="download-raw">' + icon("download") + ' 下载</button><button class="btn btn-sm" type="button" data-action="bulk" data-bulk="move">' + icon("move") + ' 移动到…</button><button class="btn btn-sm" type="button" data-action="bulk" data-bulk="copy">' + icon("copy") + ' 复制到…</button><button class="btn btn-sm" type="button" data-action="bulk" data-bulk="star">' + icon("star") + ' 收藏</button><button class="btn btn-sm btn-danger" type="button" data-action="bulk" data-bulk="trash">' + icon("trash") + " 移入回收站</button>";
    return '<div class="bulk-bar"><span class="bulk-count">已选 <strong>' + n + '</strong> 项</span><button class="btn btn-sm" type="button" data-action="bulk" data-bulk="select-all">全选本页</button><button class="btn btn-sm" type="button" data-action="bulk" data-bulk="clear">取消选择</button><div class="spacer"></div>' + btns + "</div>";
  }
  function renderFilesView() {
    if (!(S.view === "files" || S.view === "starred" || S.view === "trash")) return;
    const showFolders = S.view === "files" && !S.query.q;
    const folders = showFolders ? (S.folders || []) : [];
    const toolbar = '<div class="toolbar"><div class="filter-pills">' +
      KIND_FILTERS.map((k) => '<button type="button" class="pill' + (S.query.kind === k.key ? " active" : "") + '" data-action="filter" data-kind="' + k.key + '">' + k.label + "</button>").join("") +
      '</div><div class="toolbar-right"><select class="input" id="sort-select" aria-label="排序方式">' +
      SORT_OPTIONS.map((o) => '<option value="' + o.key + '"' + (S.query.sort === o.key ? " selected" : "") + ">" + o.label + "</option>").join("") +
      '</select><button type="button" class="icon-btn sm" data-action="sort-dir" title="' + (S.query.order === "asc" ? "当前升序，点击切换为降序" : "当前降序，点击切换为升序") + '">' + icon(S.query.order === "asc" ? "arrowUp" : "arrowDown") + "</button>" +
      '<div class="seg"><button type="button" data-action="layout" data-layout="grid" class="' + (S.layout === "grid" ? "active" : "") + '" title="网格视图">' + icon("grid") + '</button><button type="button" data-action="layout" data-layout="list" class="' + (S.layout === "list" ? "active" : "") + '" title="列表视图">' + icon("list") + "</button></div></div></div>";
    let content;
    if (!folders.length && !S.files.length) content = emptyStateHtml();
    else if (S.layout === "list") content = '<div class="file-list">' + folders.map(folderRowHtml).join("") + S.files.map(renderFileRow).join("") + "</div>";
    else content = '<div class="file-grid">' + folders.map(folderCardHtml).join("") + S.files.map(renderFileCard).join("") + "</div>";
    const pager = S.pages > 1
      ? '<div class="pager"><button type="button" class="pager-btn" data-action="page" data-page="' + (S.page - 1) + '"' + (S.page <= 1 ? " disabled" : "") + ">" + icon("chevronLeft") + '</button><span class="pager-text">第 ' + S.page + " / " + S.pages + " 页 · 共 " + S.total + ' 个文件</span><button type="button" class="pager-btn" data-action="page" data-page="' + (S.page + 1) + '"' + (S.page >= S.pages ? " disabled" : "") + ">" + icon("chevronRight") + "</button></div>"
      : "";
    const showStats = S.view === "files" && !S.folderId && !S.query.q;
    $("#view").innerHTML =
      (S.view === "files" ? '<div id="stats-zone">' + (showStats ? statsHtml() : "") + '</div><section class="uploads-panel" id="uploads-panel"></section>' : "") +
      crumbsHtml() + toolbar + '<div id="bulk-zone">' + bulkBarHtml() + "</div>" + content + pager;
    updateViewSub();
    updateTopbarTitle();
    if (S.view === "files") { renderUploadsPanel(); if (showStats && S.stats) updateStatsZone(); }
  }
  function syncSelectionUI() {
    $$("#view .file-card[data-id], #view .file-row[data-id]").forEach((card) => {
      const id = card.dataset.id, sel = S.selection.has(id);
      card.classList.toggle("selected", sel);
      const cb = card.querySelector('input[data-action="select"]'); if (cb) cb.checked = sel;
    });
    const zone = $("#bulk-zone"); if (zone) zone.innerHTML = bulkBarHtml();
  }
  function triggerUrlDownload(url, filename) {
    const a = document.createElement("a");
    a.href = url; a.download = filename || "download";
    document.body.appendChild(a); a.click(); a.remove();
  }
  function triggerDownload(f) { triggerUrlDownload("/api/files/" + f.id + "/download", f.name || "download"); }
  async function toggleStar(f) {
    const res = await api("PATCH", "/api/files/" + f.id, { starred: !f.starred });
    f.starred = res.file.starred;
    if (S.view === "starred" && !f.starred) { toast("已取消收藏", "ok"); await refreshAfterMutation(); return; }
    $$('[data-action="star"][data-id="' + f.id + '"]').forEach((b) => b.classList.toggle("on", f.starred));
    toast(f.starred ? "已收藏" : "已取消收藏", "ok");
  }
  function renameFile(f) {
    openModal({
      title: "重命名",
      body: '<form id="rename-form"><div class="field"><label>文件名称</label><input class="input" name="name" value="' + esc(f.name) + '" maxlength="180" required></div><div class="form-error" data-err hidden></div><div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-modal-close>取消</button><button class="btn btn-primary" type="submit">保存</button></div></form>',
      onMount(modal, m) {
        const form = modal.querySelector("#rename-form");
        form.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const input = form.querySelector('input[name="name"]'), err = form.querySelector("[data-err]");
          const name = input.value.trim();
          if (!name) { err.textContent = "文件名不能为空"; err.hidden = false; return; }
          try { await api("PATCH", "/api/files/" + f.id, { name: name }); closeModal(m); toast("已重命名", "ok"); await refreshAfterMutation(); }
          catch (e2) { err.textContent = e2.message; err.hidden = false; }
        });
      },
    });
  }
  async function deleteFile(f) {
    const ok = await confirmDialog({ title: "移入回收站", message: "将「<strong>" + esc(f.name) + "</strong>」移入回收站？在回收站中还可以恢复。", confirmText: "移入回收站", danger: true });
    if (!ok) return;
    await api("DELETE", "/api/files/" + f.id);
    toast("已移入回收站", "ok");
    await refreshAfterMutation();
  }
  async function restoreFile(f) {
    await api("POST", "/api/files/" + f.id + "/restore");
    toast("已恢复文件", "ok");
    await refreshAfterMutation();
  }
  async function permanentDelete(f) {
    const ok = await confirmDialog({ title: "彻底删除", message: "确定彻底删除「<strong>" + esc(f.name) + "</strong>」吗？<br>此操作<strong>无法恢复</strong>。", confirmText: "彻底删除", danger: true });
    if (!ok) return;
    await api("DELETE", "/api/files/" + f.id + "/permanent");
    toast("已彻底删除", "ok");
    await refreshAfterMutation();
  }
  async function quickCopyLink(f, direct) {
    const res = await api("POST", "/api/files/" + f.id + "/quick-link");
    copyToClipboard(direct ? res.share.directUrl : res.share.url, direct ? "直链已复制（打开即下载）" : "分享链接已复制");
    if (res.created) f.shareCount = (f.shareCount || 0) + 1;
  }
  function openFileMenu(f, anchor) {
    const isTrash = S.view === "trash";
    const items = [];
    if (!isTrash) {
      if (fileVisual(f).pk !== "none") items.push({ label: "预览", icon: "eye", onClick: () => openPreview(f) });
      items.push({ label: "下载", icon: "download", onClick: () => triggerDownload(f) });
      items.push({ label: "复制分享链接", icon: "link", onClick: () => quickCopyLink(f, false) });
      items.push({ label: "复制直链（打开即下载）", icon: "zap", onClick: () => quickCopyLink(f, true) });
      items.push({ label: "分享管理（密码 / 有效期…）", icon: "settings", onClick: () => openShareModal(f) });
      items.push({ sep: true });
      items.push({ label: "重命名", icon: "edit", onClick: () => renameFile(f) });
      items.push({ label: "移动到…", icon: "move", onClick: () => moveFileTo(f) });
      items.push({ label: "复制到…", icon: "copy", onClick: () => copyFileTo(f) });
      items.push({ label: f.starred ? "取消收藏" : "收藏", icon: "star", onClick: () => toggleStar(f) });
      items.push({ sep: true });
      items.push({ label: "移入回收站", icon: "trash", danger: true, onClick: () => deleteFile(f) });
    } else {
      items.push({ label: "恢复文件", icon: "rotate", onClick: () => restoreFile(f) });
      items.push({ label: "彻底删除", icon: "trash", danger: true, onClick: () => permanentDelete(f) });
    }
    openMenu(anchor, items);
  }
  // ---------- 文件夹操作 ----------
  function newFolderModal(parentId) {
    const inFolder = !!(parentId && S.currentFolder && S.currentFolder.id === parentId);
    openModal({
      title: "新建文件夹",
      body: '<form id="nf-form"><div class="field"><label>文件夹名称' + (inFolder ? "（建在「" + esc(S.currentFolder.name) + "」里）" : "（建在当前目录）") + '</label><input class="input" name="name" maxlength="120" placeholder="例如：照片、工作资料" required></div><div class="form-error" data-err hidden></div><div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-modal-close>取消</button><button class="btn btn-primary" type="submit">创建</button></div></form>',
      onMount(modal, m) {
        const form = modal.querySelector("#nf-form");
        form.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const input = form.querySelector('input[name="name"]'), err = form.querySelector("[data-err]");
          err.hidden = true;
          const name = input.value.trim();
          if (!name) { err.textContent = "文件夹名称不能为空"; err.hidden = false; return; }
          try {
            await api("POST", "/api/folders", { name: name, parentId: parentId || undefined });
            closeModal(m); toast("已新建文件夹", "ok"); await refreshAfterMutation();
          } catch (e2) { err.textContent = e2.message; err.hidden = false; }
        });
      },
    });
  }
  function renameFolder(fo) {
    openModal({
      title: "重命名文件夹",
      body: '<form id="rf-form"><div class="field"><label>文件夹名称</label><input class="input" name="name" value="' + esc(fo.name) + '" maxlength="120" required></div><div class="form-error" data-err hidden></div><div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-modal-close>取消</button><button class="btn btn-primary" type="submit">保存</button></div></form>',
      onMount(modal, m) {
        const form = modal.querySelector("#rf-form");
        form.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const input = form.querySelector('input[name="name"]'), err = form.querySelector("[data-err]");
          err.hidden = true;
          const name = input.value.trim();
          if (!name) { err.textContent = "文件夹名称不能为空"; err.hidden = false; return; }
          try { await api("PATCH", "/api/folders/" + fo.id, { name: name }); closeModal(m); toast("已重命名", "ok"); await refreshAfterMutation(); }
          catch (e2) { err.textContent = e2.message; err.hidden = false; }
        });
      },
    });
  }
  async function deleteFolder(fo) {
    const ok = await confirmDialog({ title: "删除文件夹", message: "将删除文件夹「<strong>" + esc(fo.name) + "</strong>」及其中的全部内容。<br>里面的文件会移入回收站（可恢复），文件夹本身立即删除。", confirmText: "删除文件夹", danger: true });
    if (!ok) return;
    const r = await api("DELETE", "/api/folders/" + fo.id);
    toast("已删除文件夹" + (r.filesTrashed ? "，" + r.filesTrashed + " 个文件移入回收站" : ""), "ok");
    if (S.folderId === fo.id) navigateFolder(fo.parentId || null); else await refreshAfterMutation();
  }
  async function fetchAllFolders() {
    const r = await api("GET", "/api/folders/tree");
    return r.folders || [];
  }
  function descendantsOf(folders, rootId) {
    const out = new Set([rootId]);
    let changed = true;
    while (changed) { changed = false; for (const f of folders) { if (f.parentId && out.has(f.parentId) && !out.has(f.id)) { out.add(f.id); changed = true; } } }
    return out;
  }
  // 文件夹选择器：逐级浏览 + 可直接新建文件夹
  async function openFolderPicker(opts) {
    opts = opts || {};
    let folders = opts.folders;
    if (!folders) { try { folders = await fetchAllFolders(); } catch (e) { toast(e.message, "error"); return; } }
    const excluded = opts.excludeIds || new Set();
    const visible = folders.filter((f) => !excluded.has(f.id));
    const byId = new Map(visible.map((f) => [f.id, f]));
    let cur = opts.initialId && byId.has(opts.initialId) ? opts.initialId : null;
    const childrenOf = (pid) => visible.filter((f) => (f.parentId || null) === (pid || null)).sort((a, b) => String(a.name).localeCompare(String(b.name), "zh"));
    const pathOf = (id) => { const out = []; let c = id, guard = 0; while (c && byId.has(c) && guard++ < 60) { out.unshift(byId.get(c)); c = byId.get(c).parentId || null; } return out; };
    const body = '<div class="fp">' +
      '<div class="fp-path" data-fp-path></div>' +
      '<div class="fp-list" data-fp-list></div>' +
      '<div class="fp-new" data-fp-newrow hidden><input class="input" data-fp-input maxlength="120" placeholder="新文件夹名称"><button type="button" class="btn btn-sm btn-primary" data-fp-create>创建</button><button type="button" class="btn btn-sm" data-fp-cancel-new>取消</button></div>' +
      '<div class="fp-foot"><button type="button" class="btn btn-sm" data-fp-new>' + icon("plus") + ' 新建文件夹</button><span style="flex:1"></span><button type="button" class="btn" data-modal-close>取消</button><button type="button" class="btn btn-primary" data-fp-ok></button></div>' +
      "</div>";
    const m = openModal({ title: opts.title || "选择文件夹", body: body });
    const root = m.overlay;
    const q = (sel) => root.querySelector(sel);
    function draw() {
      const path = pathOf(cur);
      q("[data-fp-path]").innerHTML = '<div class="crumbs"><a href="#" data-fp-go="">' + icon("folder") + "<span>全部文件</span></a>" +
        path.map((f) => '<span class="crumb-sep">' + icon("chevronRight") + '</span><a href="#" data-fp-go="' + f.id + '">' + esc(f.name) + "</a>").join("") + "</div>";
      let listHtml = "";
      if (cur) listHtml += '<button type="button" class="fp-item" data-fp-go="' + ((byId.get(cur) || {}).parentId || "") + '">' + icon("arrowUp") + '<span class="fp-name">上一级</span></button>';
      const kids = childrenOf(cur);
      listHtml += kids.map((f) => '<button type="button" class="fp-item" data-fp-go="' + f.id + '">' + icon("folder") + '<span class="fp-name">' + esc(f.name) + '</span><span class="fp-meta">' + (f.fileCount != null ? f.fileCount + " 项" : "") + "</span>" + icon("chevronRight") + "</button>").join("");
      if (!kids.length) listHtml += '<div class="fp-empty">这里没有子文件夹，可以直接选这里</div>';
      q("[data-fp-list]").innerHTML = listHtml;
      q("[data-fp-ok]").textContent = (opts.confirmText || "选这里") + (cur ? "「" + ((byId.get(cur) || {}).name || "") + "」" : "「全部文件」");
    }
    function showNewRow() { const r = q("[data-fp-newrow]"); r.hidden = false; const inp = q("[data-fp-input]"); inp.value = ""; setTimeout(() => { try { inp.focus(); } catch (e) {} }, 30); }
    function hideNewRow() { q("[data-fp-newrow]").hidden = true; }
    async function createNew() {
      const inp = q("[data-fp-input]");
      const name = inp.value.trim();
      if (!name) { inp.focus(); return; }
      const btn = q("[data-fp-create]"); if (btn.disabled) return; btn.disabled = true;
      try {
        const res = await api("POST", "/api/folders", { name: name, parentId: cur || undefined });
        const nf = res.folder;
        visible.push(nf); byId.set(nf.id, nf);
        cur = nf.id; hideNewRow(); draw();
        toast("已新建文件夹「" + nf.name + "」", "ok");
      } catch (e) { toast(e.message, "error"); }
      finally { btn.disabled = false; }
    }
    root.addEventListener("click", async (e) => {
      const go = e.target.closest("[data-fp-go]");
      if (go) { e.preventDefault(); cur = go.dataset.fpGo || null; hideNewRow(); draw(); return; }
      if (e.target.closest("[data-fp-new]")) { showNewRow(); return; }
      if (e.target.closest("[data-fp-cancel-new]")) { hideNewRow(); return; }
      if (e.target.closest("[data-fp-create]")) { await createNew(); return; }
      const ok = e.target.closest("[data-fp-ok]");
      if (ok) {
        if (ok.disabled) return; ok.disabled = true;
        try { await opts.onPick(cur || null); closeModal(m); }
        catch (err) { ok.disabled = false; toast(err.message, "error"); }
      }
    });
    root.addEventListener("keydown", (e) => {
      if (e.target && e.target.matches && e.target.matches("[data-fp-input]") && e.key === "Enter") { e.preventDefault(); createNew(); }
    });
    draw();
  }
  async function moveFolder(fo) {
    let folders; try { folders = await fetchAllFolders(); } catch (e) { toast(e.message, "error"); return; }
    await openFolderPicker({
      title: "移动文件夹「" + fo.name + "」到…", confirmText: "移动到这里", folders: folders,
      initialId: fo.parentId || null, excludeIds: descendantsOf(folders, fo.id),
      onPick: async (targetId) => {
        await api("POST", "/api/folders/" + fo.id + "/move", { targetId: targetId || null });
        toast("已移动文件夹", "ok"); await refreshAfterMutation();
      },
    });
  }
  async function moveFileTo(f) {
    await openFolderPicker({
      title: "移动「" + f.name + "」到…", confirmText: "移动到这里", initialId: f.folderId || null,
      onPick: async (targetId) => {
        await api("POST", "/api/files/move", { ids: [f.id], targetId: targetId || null });
        toast("已移动", "ok"); await refreshAfterMutation();
      },
    });
  }
  async function copyFileTo(f) {
    await openFolderPicker({
      title: "复制「" + f.name + "」到…", confirmText: "复制到这里", initialId: f.folderId || null,
      onPick: async (targetId) => {
        await api("POST", "/api/files/copy", { ids: [f.id], targetId: targetId || null });
        toast("已复制一份", "ok"); await refreshAfterMutation();
      },
    });
  }
  function openFolderMenu(fo, anchor) {
    openMenu(anchor, [
      { label: "打开", icon: "folder", onClick: () => navigateFolder(fo.id) },
      { label: "分享文件夹", icon: "link", onClick: () => openShareModal(fo, "folder") },
      { sep: true },
      { label: "重命名", icon: "edit", onClick: () => renameFolder(fo) },
      { label: "移动到…", icon: "move", onClick: () => moveFolder(fo) },
      { sep: true },
      { label: "删除文件夹", icon: "trash", danger: true, onClick: () => deleteFolder(fo) },
    ]);
  }
  async function downloadZip(ids) {
    // 先换一次性票据，再交给浏览器原生下载（下载管理器接管，切到后台 / 锁屏充电也会继续下，页面关了也能下完）
    const res = await api("POST", "/api/files/zip-ticket", { ids: ids });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
    triggerUrlDownload("/api/files/zip?ticket=" + encodeURIComponent(res.ticket), "omnishare-" + stamp + ".zip");
    toast("压缩包开始下载，切到后台也会继续", "ok");
  }
  async function handleBulk(action) {
    if (action === "clear") { S.selection.clear(); syncSelectionUI(); return; }
    if (action === "select-all") { S.files.forEach((f) => S.selection.add(f.id)); syncSelectionUI(); return; }
    if (action === "empty") {
      const ok = await confirmDialog({ title: "清空回收站", message: "回收站里的所有文件将被<strong>永久删除</strong>，无法恢复。", confirmText: "清空回收站", danger: true });
      if (!ok) return;
      const r = await api("DELETE", "/api/files/trash");
      toast("已清空回收站（" + r.removed + " 个文件）", "ok");
      S.selection.clear(); await refreshAfterMutation(); return;
    }
    const ids = Array.from(S.selection);
    if (!ids.length) return;
    if (action === "download") { await downloadZip(ids); return; }
    if (action === "download-raw") {
      const files = ids.map((id) => S.files.find((f) => f.id === id)).filter(Boolean);
      if (!files.length) return;
      toast("开始下载 " + files.length + " 个文件…", "info");
      // 逐个触发浏览器下载；间隔一下，避免被浏览器的"多文件下载"拦截合并
      for (let i = 0; i < files.length; i++) {
        if (i > 0) await new Promise((r) => setTimeout(r, 400));
        triggerDownload(files[i]);
      }
      return;
    }
    if (action === "move") {
      await openFolderPicker({
        title: "移动 " + ids.length + " 个文件到…", confirmText: "移动到这里", initialId: S.folderId || null,
        onPick: async (targetId) => {
          await api("POST", "/api/files/move", { ids: ids, targetId: targetId || null });
          toast("已移动 " + ids.length + " 个文件", "ok"); S.selection.clear(); await refreshAfterMutation();
        },
      });
      return;
    }
    if (action === "copy") {
      await openFolderPicker({
        title: "复制 " + ids.length + " 个文件到…", confirmText: "复制到这里", initialId: S.folderId || null,
        onPick: async (targetId) => {
          await api("POST", "/api/files/copy", { ids: ids, targetId: targetId || null });
          toast("已复制 " + ids.length + " 个文件", "ok"); S.selection.clear(); await refreshAfterMutation();
        },
      });
      return;
    }
    if (action === "trash") {
      const ok = await confirmDialog({ title: "移入回收站", message: "确定将选中的 <strong>" + ids.length + "</strong> 个文件移入回收站吗？", confirmText: "移入回收站", danger: true });
      if (!ok) return;
      await api("POST", "/api/files/batch", { action: "trash", ids: ids });
      toast("已移入回收站 " + ids.length + " 个文件", "ok"); S.selection.clear(); await refreshAfterMutation(); return;
    }
    if (action === "restore") {
      await api("POST", "/api/files/batch", { action: "restore", ids: ids });
      toast("已恢复所选文件", "ok"); S.selection.clear(); await refreshAfterMutation(); return;
    }
    if (action === "delete") {
      const ok = await confirmDialog({ title: "彻底删除", message: "确定永久删除选中的 <strong>" + ids.length + "</strong> 个文件吗？此操作<strong>无法恢复</strong>。", confirmText: "彻底删除", danger: true });
      if (!ok) return;
      await api("POST", "/api/files/batch", { action: "delete", ids: ids });
      toast("已彻底删除", "ok"); S.selection.clear(); await refreshAfterMutation(); return;
    }
    if (action === "star") {
      await api("POST", "/api/files/batch", { action: "star", ids: ids });
      toast("已收藏", "ok"); S.selection.clear(); await refreshAfterMutation(); return;
    }
  }
  async function refreshAfterMutation() {
    try {
      const d = await api("GET", "/api/auth/me", null, { authRedirect: false });
      if (d.user) { S.me = d.user; S.site = d.site || S.site; renderSidebar(); }
    } catch (e) {}
    if (S.view === "files" || S.view === "starred" || S.view === "trash") {
      const ok = await loadFiles();
      if (ok) { if (MODALS.length) S.pendingRefresh = true; else renderFilesView(); }
    }
    if (S.view === "files" || S.view === "starred" || S.view === "trash") loadStats();
  }

  // ============================================================
  // 分块上传管理器
  // ============================================================
  const UM = (function () {
    const entries = [];
    const cancelledIds = new Set(); // 已取消的上传：忽略浏览器后台任务迟到的失败通知
    let renderTimer = null;
    const CONCURRENCY = 3;

    function scheduleRender() {
      if (renderTimer) return;
      renderTimer = setTimeout(() => { renderTimer = null; renderUploadsPanel(); }, 120);
    }
    function chunkBytesOf(e, i) { return i === e.totalChunks - 1 ? e.size - e.chunkSize * (e.totalChunks - 1) : e.chunkSize; }
    function receivedBytesOf(e) { let done = 0; for (const i of e.uploaded) done += chunkBytesOf(e, i); return done; }
    function bytesDone(e) {
      if (e.mode === "bg") return Math.min(e.size, (e.baseBytes || 0) + (e.bgLoaded || 0));
      let done = receivedBytesOf(e);
      for (const v of e.inflight.values()) done += v;
      return Math.min(done, e.size);
    }
    function pctOf(e) { return e.size > 0 ? Math.min(100, (bytesDone(e) / e.size) * 100) : 0; }

    // ---------- 后台上传（Service Worker Background Fetch）：交给浏览器传输，切 App / 锁屏也会继续 ----------
    let bgRegPromise = null;
    function getBgReg() {
      if (!("serviceWorker" in navigator)) return Promise.resolve(null);
      if (!bgRegPromise) bgRegPromise = navigator.serviceWorker.ready.then((reg) => {
        const ok = !!(reg && reg.backgroundFetch);
        window.__osBgSupported = ok;
        scheduleRender();
        return ok ? reg : null;
      }).catch(() => { window.__osBgSupported = false; return null; });
      return bgRegPromise;
    }
    function withTimeout(p, ms) { return Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]); }

    async function pump(e) {
      if (e.status !== "uploading" || !e.file) return;
      const reg = await withTimeout(getBgReg(), 3000);
      if (e.status !== "uploading" || !e.file) return;
      if (reg && reg.backgroundFetch) return startBackgroundFetch(e, reg);
      return runEntry(e);
    }

    async function startBackgroundFetch(e, reg) {
      if (e.status !== "uploading" || !e.file) return;
      const id = "omni-" + e.uploadId + "-" + Math.random().toString(36).slice(2, 7);
      const reqs = [];
      for (let i = 0; i < e.totalChunks; i++) {
        if (e.uploaded.has(i)) continue;
        const start = i * e.chunkSize, end = Math.min(e.size, start + e.chunkSize);
        reqs.push(new Request("/api/uploads/" + e.uploadId + "/chunks/" + i + "?job=" + encodeURIComponent(id), {
          method: "PUT", body: e.file.slice(start, end), credentials: "include",
          headers: { "Content-Type": "application/octet-stream" },
        }));
      }
      if (!reqs.length) { return runEntry(e); }
      e.mode = "bg"; e.baseBytes = receivedBytesOf(e); e.bgLoaded = 0;
      try {
        // 解除服务端暂停标记并声明只接受本任务的分块（暂停后继续上传时，旧的浏览器后台任务收不到认可会自动结束）
        await api("DELETE", "/api/uploads/" + e.uploadId + "/hold?job=" + encodeURIComponent(id), null, { authRedirect: false }).catch(() => {});
        if (e.status !== "uploading") {
          if (e.status === "paused") api("POST", "/api/uploads/" + e.uploadId + "/hold", null, { authRedirect: false }).catch(() => {});
          return;
        }
        const bf = await reg.backgroundFetch.fetch(id, reqs, {
          title: "上传 " + e.name,
          icons: [{ src: "/static/favicon.svg", sizes: "any", type: "image/svg+xml" }],
        });
        e.bg = bf; e.bgId = id;
        if (e.status !== "uploading") {
          // 注册过程中被暂停/取消：不调用 bf.abort()（Chrome Android 上取消后台任务可能导致浏览器闪退），
          // 由服务端拒绝后续分块（暂停→hold 409 / 取消→已删除 404），让浏览器自己结束任务并收起通知
          if (e.status === "paused") api("POST", "/api/uploads/" + e.uploadId + "/hold", null, { authRedirect: false }).catch(() => {});
          return;
        }
        const onProgress = () => { if (e.bg === bf) { e.bgLoaded = bf.uploaded || 0; scheduleRender(); } };
        bf.addEventListener("progress", onProgress);
        onProgress();
      } catch (err) {
        // 浏览器不支持 / 配额不足 / 无法保存请求体：退回页面内分块上传
        e.mode = ""; e.bg = null;
        if (e.status === "uploading") runEntry(e);
      }
    }

    async function attachRunningBackground() {
      try {
        const reg = await withTimeout(getBgReg(), 3000);
        if (!reg || !reg.backgroundFetch) return;
        const ids = await reg.backgroundFetch.getIds();
        for (const id of ids) {
          if (!String(id).startsWith("omni-")) continue;
          const uploadId = String(id).split("-")[1];
          const bf = await reg.backgroundFetch.get(id);
          if (!bf) continue;
          const e = entries.find((x) => x.uploadId === uploadId);
          if (!e || e.status === "done") continue;
          e.mode = "bg"; e.status = "uploading"; e.error = ""; e.speed = 0; e.bg = bf; e.bgId = id;
          e.baseBytes = receivedBytesOf(e); e.bgLoaded = bf.uploaded || 0;
          bf.addEventListener("progress", () => { if (e.bg === bf) { e.bgLoaded = bf.uploaded || 0; scheduleRender(); } });
          scheduleRender();
        }
      } catch (err) {}
    }

    function sameJob(e, d) { return !e || !e.bgId || !d.jobId || e.bgId === d.jobId; }
    async function reconcileBackground() {
      // 页面回到前台时核对：浏览器里已不存在的后台任务（被浏览器/系统取消）→ 标记为中断，可点重试从断点继续
      try {
        const reg = await withTimeout(getBgReg(), 3000);
        if (!reg || !reg.backgroundFetch) return;
        const ids = await reg.backgroundFetch.getIds();
        let changed = false;
        for (const e of entries) {
          if (e.status === "uploading" && e.mode === "bg" && e.bg && e.bgId && !ids.includes(e.bgId)) {
            e.status = "error"; e.error = "后台上传被浏览器取消，点重试继续"; e.mode = ""; e.bg = null; e.bgId = ""; e.speed = 0; changed = true;
            toast("「" + e.name + "」后台上传被浏览器取消，可点重试继续", "error");
          }
        }
        if (changed) scheduleRender();
      } catch (err) {}
    }
    function onBgMessage(d) {
      if (!d || !d.uploadId || String(d.type || "").indexOf("bg-upload-") !== 0) return;
      const e = entries.find((x) => x.uploadId === d.uploadId) || null;
      if (!e && cancelledIds.has(d.uploadId)) return; // 用户已取消，忽略迟到的完成/失败通知
      // 旧任务的迟到消息（暂停后重试已开了新任务）：忽略
      if (e && e.status === "uploading" && e.mode === "bg" && !sameJob(e, d)) return;
      if (d.type === "bg-upload-complete") {
        if (!d.ok) {
          if (e) { e.status = "error"; e.error = d.error || "合并失败"; e.mode = ""; e.bg = null; e.speed = 0; scheduleRender(); }
          toast("上传失败：" + (d.error || "合并失败"), "error");
          return;
        }
        const file = d.file || {};
        if (e) {
          e.status = "done"; e.result = file; e.mode = ""; e.bg = null; e.speed = 0; scheduleRender();
          setTimeout(() => { const j = entries.indexOf(e); if (j >= 0 && e.status === "done") { entries.splice(j, 1); scheduleRender(); } }, 2600);
        }
        toast("「" + (file.name || (e && e.name) || "文件") + "」上传完成", "ok");
        refreshAfterMutation();
      } else if (d.type === "bg-upload-fail") {
        if (e && e.bg && (e.status === "uploading" || e.status === "init")) {
          e.status = "error"; e.error = "后台上传中断，点重试可从断点继续"; e.mode = ""; e.bg = null; e.bgId = ""; e.speed = 0; scheduleRender();
          toast("「" + e.name + "」后台上传中断，可点重试继续", "error");
        }
      } else if (d.type === "bg-upload-abort") {
        // 用户自己点暂停/取消时状态已先改掉，这里只处理"浏览器/系统把后台任务取消了"的情况
        if (e && e.status === "uploading" && e.mode === "bg" && e.bg && sameJob(e, d)) {
          e.status = "error"; e.error = "后台上传被浏览器取消，点重试继续"; e.mode = ""; e.bg = null; e.bgId = ""; e.speed = 0; scheduleRender();
          toast("「" + e.name + "」后台上传被浏览器取消，可点重试继续", "error");
        }
      }
    }
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", (ev) => onBgMessage(ev.data));
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    async function initEntry(e) {
      try {
        const res = await api("POST", "/api/uploads", { name: e.name, size: e.size, mime: e.mime, folderId: e.folderId || undefined });
        if (e.status === "cancelled") { api("DELETE", "/api/uploads/" + res.upload.id).catch(() => {}); return; }
        e.uploadId = res.upload.id; e.chunkSize = res.upload.chunkSize; e.totalChunks = res.upload.totalChunks;
        e.uploaded = new Set(res.upload.received || []);
        if (e.status === "init" || e.status === "error") { e.status = "uploading"; e.error = ""; pump(e); }
        scheduleRender();
      } catch (err) {
        if (e.status === "cancelled") return;
        e.status = "error"; e.error = err.message || "初始化上传失败"; scheduleRender();
      }
    }
    function uploadChunk(e, idx) {
      return new Promise((resolve, reject) => {
        const start = idx * e.chunkSize, end = Math.min(e.size, start + e.chunkSize);
        const blob = e.file.slice(start, end);
        const xhr = new XMLHttpRequest();
        e.xhrs.set(idx, xhr);
        xhr.open("PUT", "/api/uploads/" + e.uploadId + "/chunks/" + idx);
        xhr.setRequestHeader("Content-Type", "application/octet-stream");
        xhr.upload.onprogress = (ev) => { if (ev.lengthComputable) e.inflight.set(idx, ev.loaded); };
        xhr.onload = () => {
          e.xhrs.delete(idx);
          if (xhr.status >= 200 && xhr.status < 300) return resolve();
          let msg = "分块上传失败（HTTP " + xhr.status + "）";
          try { msg = JSON.parse(xhr.responseText).error || msg; } catch (err) {}
          reject(new Error(msg));
        };
        xhr.onerror = () => { e.xhrs.delete(idx); reject(new Error("网络错误，分块上传失败")); };
        xhr.onabort = () => { e.xhrs.delete(idx); reject(new Error("已暂停")); };
        xhr.send(blob);
      });
    }
    async function runEntry(e) {
      if (e.running || !e.file) return;
      e.running = true;
      try {
        while (e.status === "uploading") {
          if (e.uploaded.size >= e.totalChunks) break;
          const batch = [];
          for (let i = 0; i < e.totalChunks && batch.length < CONCURRENCY; i++) {
            if (!e.uploaded.has(i) && !e.inflight.has(i)) batch.push(i);
          }
          if (!batch.length) { await sleep(120); continue; }
          await Promise.all(batch.map(async (idx) => {
            e.inflight.set(idx, 0);
            try { await uploadChunk(e, idx); e.uploaded.add(idx); }
            finally { e.inflight.delete(idx); }
          }));
        }
        if (e.status === "uploading" && e.uploaded.size >= e.totalChunks) {
          e.status = "merging"; e.speed = 0; scheduleRender();
          const res = await api("POST", "/api/uploads/" + e.uploadId + "/complete");
          e.status = "done"; e.result = res.file; scheduleRender();
          toast("「" + e.name + "」上传完成", "ok");
          refreshAfterMutation();
          setTimeout(() => { const i = entries.indexOf(e); if (i >= 0 && e.status === "done") { entries.splice(i, 1); scheduleRender(); } }, 2600);
        }
      } catch (err) {
        if (e.status !== "paused" && e.status !== "cancelled") {
          e.status = "error"; e.error = err.message || "上传失败"; e.speed = 0;
          if (document.hidden) e.wasHidden = true;
          scheduleRender();
          if (e.error !== "已暂停") toast("上传失败：" + e.error, "error");
        }
      } finally {
        e.running = false;
      }
    }
    function add(files) {
      let added = 0;
      const targetFolder = (S.view === "files" && !S.query.q) ? (S.folderId || null) : null;
      for (const file of files) {
        if (!file.size) { toast("「" + file.name + "」是空文件，已跳过", "error"); continue; }
        // 队列里有同名同大小的待续传任务：直接把文件接上继续传，不另开新任务
        const pending = entries.find((x) => x.status === "needs-file" && !x.file && x.name === file.name && x.size === file.size);
        if (pending) { pending.file = file; pending.status = "uploading"; pending.error = ""; pending.speed = 0; added++; pump(pending); continue; }
        const e = { key: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name: file.name, size: file.size, mime: file.type || "", file: file, folderId: targetFolder, uploadId: null, chunkSize: 0, totalChunks: 0, uploaded: new Set(), inflight: new Map(), xhrs: new Map(), status: "init", error: "", speed: 0 };
        entries.push(e); added++;
        initEntry(e);
      }
      if (added) { scheduleRender(); toast("开始上传 " + added + " 个文件", "info", 1800); }
      return added;
    }
    function pause(e) {
      if (!e || e.status !== "uploading") return;
      e.status = "paused"; e.speed = 0;
      if (e.bg || e.mode === "bg") {
        // 不调用 bf.abort()（Chrome Android 上取消后台任务可能闪退）：让服务端拒绝后续分块，后台任务自然结束并收起通知
        const id = e.uploadId;
        e.bg = null; e.bgId = ""; e.mode = ""; e.bgPaused = true;
        e.holdPromise = api("POST", "/api/uploads/" + id + "/hold", null, { authRedirect: false }).catch(() => {});
      }
      for (const xhr of e.xhrs.values()) { try { xhr.abort(); } catch (err) {} }
      e.xhrs.clear(); e.inflight.clear(); scheduleRender();
    }
    function resume(e) {
      if (!e || e.status !== "paused") return;
      if (e.bgPaused || e.mode === "bg" || e.bg) { e.bgPaused = false; e.mode = ""; e.bg = null; e.bgId = ""; e.status = "uploading"; retry(e); return; }
      e.status = "uploading"; e.error = ""; scheduleRender(); runEntry(e);
    }
    function cancel(e) {
      if (!e) return;
      e.status = "cancelled"; e.bgPaused = false;
      // 不调用 bf.abort()（Chrome Android 上取消后台任务可能导致浏览器闪退）：
      // 删除服务端上传记录后，待传分块会得到 404，浏览器后台任务自然失败结束并收起通知
      if (e.bg || e.bgId || e.mode === "bg") { e.bg = null; e.bgId = ""; e.mode = ""; }
      if (e.uploadId) { const cid = e.uploadId; cancelledIds.add(cid); setTimeout(() => cancelledIds.delete(cid), 120000); }
      for (const xhr of e.xhrs.values()) { try { xhr.abort(); } catch (err) {} }
      e.xhrs.clear(); e.inflight.clear();
      if (e.uploadId) api("DELETE", "/api/uploads/" + e.uploadId, null, { authRedirect: false }).catch(() => {});
      const i = entries.indexOf(e); if (i >= 0) entries.splice(i, 1);
      scheduleRender();
    }
    async function retry(e) {
      if (!e) return;
      if (!e.uploadId) { e.status = "init"; e.error = ""; scheduleRender(); initEntry(e); return; }
      // 先等暂停标记落库完成，避免"解除暂停"先于"暂停"到达服务端
      if (e.holdPromise) { await e.holdPromise; e.holdPromise = null; }
      try {
        const res = await api("GET", "/api/uploads/" + e.uploadId);
        e.uploaded = new Set(res.upload.received || []); e.chunkSize = res.upload.chunkSize; e.totalChunks = res.upload.totalChunks;
      } catch (err) {
        e.uploadId = null; e.uploaded = new Set(); e.status = "init"; e.error = ""; scheduleRender(); initEntry(e); return;
      }
      e.mode = ""; e.bg = null; e.bgId = ""; e.error = ""; e.status = "uploading"; scheduleRender(); pump(e);
    }
    function chooseFile(e) {
      if (!e) return;
      const input = document.createElement("input");
      input.type = "file"; input.style.display = "none";
      document.body.appendChild(input);
      input.addEventListener("change", () => {
        const file = input.files && input.files[0]; input.remove();
        if (!file) return;
        if (file.size !== e.size) { toast("文件大小不一致（需要 " + fmtSize(e.size) + "），无法续传", "error"); return; }
        e.file = file; e.status = "uploading"; e.error = ""; e.speed = 0; scheduleRender(); pump(e);
      });
      input.click();
    }
    async function loadPending() {
      try {
        const res = await api("GET", "/api/uploads");
        let added = 0;
        for (const u of (res.items || [])) {
          if (entries.some((e) => e.uploadId === u.id)) continue;
          if (u.received.length >= u.totalChunks) continue;
          entries.push({ key: "r" + u.id, name: u.name, size: u.size, mime: u.mime, file: null, uploadId: u.id, chunkSize: u.chunkSize, totalChunks: u.totalChunks, uploaded: new Set(u.received), inflight: new Map(), xhrs: new Map(), status: "needs-file", error: "", speed: 0 });
          added++;
        }
        if (added) scheduleRender();
      } catch (e) {}
      await attachRunningBackground();
    }
    function renderUploadsPanel() {
      if (MODALS.length) { panelRenderPending = true; return; }
      const panel = document.getElementById("uploads-panel");
      if (!panel) return;
      if (!entries.length) { panel.innerHTML = ""; return; }
      const rows = entries.map((e) => {
        const v = fileVisual({ name: e.name, mime: e.mime, previewKind: window.OmniPreview ? window.OmniPreview.previewKind(e.name, e.mime) : "none" });
        const pct = e.status === "done" ? 100 : pctOf(e);
        const done = bytesDone(e);
        let statusText = "", cls = "";
        if (e.status === "uploading") {
          statusText = fmtSize(done) + " / " + fmtSize(e.size) + " · " + pct.toFixed(0) + "%" + (e.speed > 0 ? " · " + fmtSize(e.speed) + "/s · 剩余 " + fmtDuration((e.size - done) / e.speed) : "");
        } else if (e.status === "paused") { statusText = "已暂停 · " + pct.toFixed(0) + "%"; cls = "paused"; }
        else if (e.status === "merging") statusText = "正在合并分块…";
        else if (e.status === "done") { statusText = "上传完成"; cls = "ok"; }
        else if (e.status === "error") { statusText = "失败：" + (e.error || "上传出错"); cls = "err"; }
        else if (e.status === "needs-file") statusText = "等待选择原文件续传 · 已完成 " + e.uploaded.size + "/" + e.totalChunks + " 块";
        else if (e.status === "init") statusText = "准备上传…";

        let btns = "";
        if (e.status === "uploading") btns = '<button class="icon-btn sm" type="button" data-action="upload-pause" data-key="' + e.key + '" title="暂停">' + icon("pause") + '</button><button class="icon-btn sm" type="button" data-action="upload-cancel" data-key="' + e.key + '" title="取消">' + icon("close") + "</button>";
        else if (e.status === "paused") btns = '<button class="icon-btn sm" type="button" data-action="upload-resume" data-key="' + e.key + '" title="继续">' + icon("play") + '</button><button class="icon-btn sm" type="button" data-action="upload-cancel" data-key="' + e.key + '" title="取消">' + icon("close") + "</button>";
        else if (e.status === "error") btns = '<button class="btn btn-sm" type="button" data-action="upload-retry" data-key="' + e.key + '">重试</button><button class="icon-btn sm" type="button" data-action="upload-remove" data-key="' + e.key + '" title="移除">' + icon("close") + "</button>";
        else if (e.status === "needs-file") btns = '<button class="btn btn-sm btn-primary" type="button" data-action="upload-choose" data-key="' + e.key + '">选择文件继续</button><button class="icon-btn sm" type="button" data-action="upload-cancel" data-key="' + e.key + '" title="取消">' + icon("close") + "</button>";
        else if (e.status === "init") btns = '<button class="icon-btn sm" type="button" data-action="upload-cancel" data-key="' + e.key + '" title="取消">' + icon("close") + "</button>";

        return '<div class="upload-row ' + cls + '"><span class="upload-ico">' + icon(v.icon) + '</span><div class="upload-mid">' +
          '<div class="upload-name-line"><span class="upload-name" title="' + esc(e.name) + '">' + esc(e.name) + "</span></div>" +
          '<div class="upload-bar"><i style="width:' + pct.toFixed(1) + '%"></i></div></div><div class="upload-btns">' + btns + '</div><div class="upload-status ' + cls + '">' + esc(statusText) + "</div></div>";
      }).join("");
      const hint = window.__osBgSupported === false
        ? "当前浏览器不支持后台上传，切到其他应用可能暂停，回来会自动续传；用 Chrome / Edge 打开可切后台、锁屏上传"
        : "切到后台 / 锁屏也会继续上传 · 关闭页面后重新选择原文件可续传";
      panel.innerHTML = '<div class="uploads-title">' + icon("upload") + '<span class="uploads-title-label">上传任务</span><span class="uploads-hint">· ' + hint + "</span></div>" + rows;
    }
    function byKey(key) { return entries.find((e) => e.key === key) || null; }
    function remove(e) {
      if (!e) return;
      if (e.uploadId && (e.status === "error" || e.status === "needs-file")) api("DELETE", "/api/uploads/" + e.uploadId, null, { authRedirect: false }).catch(() => {});
      const i = entries.indexOf(e); if (i >= 0) entries.splice(i, 1);
      scheduleRender();
    }

    // ---------- 上传期间保持屏幕常亮（Screen Wake Lock，不支持的浏览器自动忽略）----------
    let wakeLock = null;
    async function syncWakeLock() {
      const active = entries.some((e) => e.status === "uploading" || e.status === "init" || e.status === "merging");
      try {
        if (active && !document.hidden && navigator.wakeLock && navigator.wakeLock.request) {
          if (!wakeLock) {
            wakeLock = await navigator.wakeLock.request("screen");
            wakeLock.addEventListener("release", () => { wakeLock = null; });
          }
        } else if (wakeLock) {
          const w = wakeLock; wakeLock = null;
          try { await w.release(); } catch (err) {}
        }
      } catch (err) { wakeLock = null; }
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        // 从后台回来：屏幕重新常亮，并立即刷新一次进度显示
        for (const e of entries) { if (e.status === "uploading") { e._lastT = 0; } }
        // 浏览器不支持后台上传时，切后台可能把 XHR 掐断 → 回到页面自动从断点续传
        for (const e of entries) { if (e.status === "error" && e.wasHidden) { e.wasHidden = false; retry(e); } }
        reconcileBackground();
        scheduleRender();
      }
      syncWakeLock();
    });
    window.addEventListener("beforeunload", (ev) => {
      if (entries.some((e) => e.status === "uploading" || e.status === "init" || e.status === "merging")) {
        ev.preventDefault(); ev.returnValue = "";
      }
    });
    // 每秒刷新一次速度与进度显示
    setInterval(() => {
      syncWakeLock();
      const now = performance.now();
      let active = false;
      for (const e of entries) {
        if (e.status === "uploading") {
          active = true;
          const done = bytesDone(e);
          if (e._lastT && now > e._lastT) {
            const inst = (done - e._lastBytes) / ((now - e._lastT) / 1000);
            if (inst >= 0) e.speed = e.speed ? e.speed * 0.55 + inst * 0.45 : inst;
          }
          e._lastBytes = done; e._lastT = now;
        }
      }
      if (active) scheduleRender();
    }, 1000);

    return {
      entries: entries, add: add, pause: function (k) { pause(byKey(k)); }, resume: function (k) { resume(byKey(k)); },
      cancel: function (k) { cancel(byKey(k)); }, retry: function (k) { retry(byKey(k)); }, remove: function (k) { remove(byKey(k)); },
      chooseFile: function (k) { chooseFile(byKey(k)); }, loadPending: loadPending, renderPanel: renderUploadsPanel,
    };
  })();
  function renderUploadsPanel() { UM.renderPanel(); }

  // ============================================================
  // 在线预览
  // ============================================================
  function openPreview(f) {
    closeMenu();
    if (!window.OmniPreview) { toast("预览模块未加载", "error"); return; }
    const v = fileVisual(f);
    const overlay = document.createElement("div"); overlay.className = "modal-overlay preview-overlay";
    overlay.innerHTML = '<div class="preview-modal" role="dialog" aria-modal="true">' +
      '<div class="preview-head"><span class="p-ico ' + v.thumbClass + '">' + icon(v.icon) + "</span>" +
      '<div style="min-width:0"><div class="preview-name">' + esc(f.name) + '</div><div class="preview-meta">' + fmtSize(f.size) + " · " + esc(kindLabel(f)) + " · " + fmtDateTime(f.createdAt) + " 上传</div></div>" +
      '<div class="spacer"></div>' +
      '<button class="btn btn-sm" type="button" data-pv-download style="background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.12);color:#e9edf5">' + icon("download") + " 下载</button>" +
      '<button class="icon-btn" type="button" data-pv-close aria-label="关闭">' + icon("close") + "</button></div>" +
      '<div class="preview-stage-wrap"><div class="preview-stage" id="preview-stage"></div></div></div>';
    document.getElementById("modal-root").appendChild(overlay);
    const entry = { overlay: overlay, modal: overlay.firstElementChild, onClose: function () { try { const st = overlay.querySelector("#preview-stage"); if (st && st._cleanup) st._cleanup(); } catch (e) {} } };
    MODALS.push(entry);
    syncModalState();
    const close = () => closeModal(entry);
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
    overlay.querySelector("[data-pv-close]").addEventListener("click", close);
    overlay.querySelector("[data-pv-download]").addEventListener("click", () => triggerDownload(f));
    window.OmniPreview.render(overlay.querySelector("#preview-stage"), {
      kind: f.previewKind, name: f.name, mime: f.mime, size: f.size,
      rawUrl: "/api/files/" + f.id + "/raw", downloadUrl: "/api/files/" + f.id + "/download",
    });
  }

  // ============================================================
  // 分享弹窗 & 二维码
  // ============================================================
  const VENDOR_LOADED = {};
  function loadVendor(name) {
    if (!VENDOR_LOADED[name]) {
      VENDOR_LOADED[name] = new Promise((resolve, reject) => {
        const s = document.createElement("script"); s.src = "/vendor/" + name;
        s.onload = resolve; s.onerror = () => { delete VENDOR_LOADED[name]; reject(new Error("组件加载失败")); };
        document.head.appendChild(s);
      });
    }
    return VENDOR_LOADED[name];
  }
  function shareItemHtml(s) {
    const statusText = { active: "有效", expired: "已过期", disabled: "已停用", exhausted: "次数用完" }[s.status] || s.status;
    return '<div class="share-item" data-id="' + s.id + '">' +
      '<div class="share-item-top"><span class="status-pill status-' + s.status + '">' + statusText + "</span>" +
      (s.hasPassword ? '<span class="share-item-note">密码保护</span>' : "") +
      (s.note ? '<span class="share-item-note" title="' + esc(s.note) + '">' + esc(s.note) + "</span>" : "") +
      '<span class="share-item-date">' + fmtDate(s.createdAt) + " 创建</span></div>" +
      '<div class="share-url-row"><input readonly value="' + esc(s.url) + '" onclick="this.select()">' +
      '<button type="button" data-sact="copy">复制</button><button type="button" data-sact="copy-direct" title="' + (s.type === "folder" ? "打包下载直链" : "打开即下载的直链") + '">直链</button><button type="button" data-sact="qr">二维码</button></div>' +
      '<div class="share-item-meta"><span>访问 ' + s.viewCount + "</span><span>下载 " + s.downloadCount + (s.maxDownloads ? " / " + s.maxDownloads : "") + "</span>" +
      (s.expiresAt ? "<span>" + fmtDateTime(s.expiresAt) + " 到期</span>" : "<span>永久有效</span>") +
      (s.lastAccessAt ? "<span>最近访问 " + fmtDate(s.lastAccessAt) + "</span>" : "") +
      (s.hasPassword ? '<button type="button" class="reveal-btn" data-sact="reveal">查看密码</button><code class="pw-text" hidden></code>' : "") +
      "</div>" +
      '<div class="share-item-actions"><button type="button" data-sact="toggle">' + (s.disabled ? "启用链接" : "停用链接") + '</button><button type="button" data-sact="delete" class="danger">删除链接</button></div></div>';
  }
  async function openShareModal(f, type) {
    closeMenu();
    const isFolder = type === "folder";
    const targetPath = (isFolder ? "/api/folders/" : "/api/files/") + f.id;
    const v = isFolder ? { thumbClass: "c-folder", icon: "folder" } : fileVisual(f);
    const targetMeta = isFolder ? "文件夹 · 内容随文件夹增减实时同步" : fmtSize(f.size) + " · 每条链接都有独立的密码、有效期和下载次数限制";
    const body =
      '<div class="share-file-line"><span class="p-ico ' + v.thumbClass + '">' + icon(v.icon) + '</span><div style="min-width:0"><div class="sfl-name">' + esc(f.name) + '</div><div class="sfl-meta">' + esc(targetMeta) + "</div></div></div>" +
      '<form class="share-form" id="share-form" autocomplete="off">' +
      '<div class="share-form-title">' + icon("plus") + ' 新建分享链接</div>' +
      '<div class="field-row"><div class="field"><label>访问密码（可选）</label><div class="pw-input-wrap"><input class="input" id="sf-password" maxlength="64" placeholder="留空表示不需要密码"><button type="button" class="pw-dice" id="sf-dice" title="随机生成 8 位密码">' + icon("dice") + '</button></div></div>' +
      '<div class="field"><label>有效期</label><select class="input" id="sf-expire"><option value="">永久有效</option><option value="1">1 天</option><option value="7">7 天</option><option value="30">30 天</option><option value="custom">自定义天数…</option></select></div></div>' +
      '<div class="field-row"><div class="field" id="sf-custom-wrap" hidden><label>自定义天数（1–3650）</label><input class="input" id="sf-custom-days" type="number" min="1" max="3650" placeholder="例如 3"></div>' +
      '<div class="field"><label>最多下载次数（可选）</label><input class="input" id="sf-max" type="number" min="1" placeholder="不限制"></div>' +
      '<div class="field"><label>备注（可选）</label><input class="input" id="sf-note" maxlength="100" placeholder="例如：发给设计组"></div></div>' +
      '<div class="form-error" id="sf-error" hidden></div>' +
      '<button class="btn btn-primary btn-sm" type="submit" id="sf-submit">' + icon("link") + ' 创建分享链接</button></form>' +
      '<div class="share-list-title"><span>已有链接</span><span id="share-count"></span></div><div id="share-items"><div class="empty-mini">加载中…</div></div>';
    const m = openModal({ title: isFolder ? "分享文件夹" : "分享文件", body: body, size: "lg" });
    const modal = m.modal || m.overlay.querySelector(".modal");
    let shares = [];
    const itemsEl = modal.querySelector("#share-items"), countEl = modal.querySelector("#share-count"), errEl = modal.querySelector("#sf-error");
    function showFormError(msg) { errEl.textContent = msg; errEl.hidden = false; }
    function draw() {
      countEl.textContent = shares.length ? shares.length + " 条" : "";
      itemsEl.innerHTML = shares.length ? shares.map(shareItemHtml).join("") : '<div class="empty-mini">还没有分享链接，填写上面的选项创建第一条吧</div>';
    }
    modal.querySelector("#sf-dice").addEventListener("click", () => { modal.querySelector("#sf-password").value = randomPassword(); });
    modal.querySelector("#sf-expire").addEventListener("change", (e) => { modal.querySelector("#sf-custom-wrap").hidden = e.target.value !== "custom"; });
    modal.querySelector("#share-form").addEventListener("submit", async (e) => {
      e.preventDefault(); errEl.hidden = true;
      const password = modal.querySelector("#sf-password").value.trim();
      const expSel = modal.querySelector("#sf-expire").value;
      const payload = {};
      if (password) payload.password = password;
      if (expSel === "custom") {
        const days = Number(modal.querySelector("#sf-custom-days").value);
        if (!Number.isFinite(days) || days < 1 || days > 3650) return showFormError("自定义天数需在 1–3650 之间");
        payload.expiresInDays = days;
      } else if (expSel) payload.expiresInDays = Number(expSel);
      const maxRaw = modal.querySelector("#sf-max").value.trim();
      if (maxRaw) { const n = Number(maxRaw); if (!Number.isInteger(n) || n < 1) return showFormError("下载次数上限需为正整数"); payload.maxDownloads = n; }
      const note = modal.querySelector("#sf-note").value.trim(); if (note) payload.note = note;
      const btn = modal.querySelector("#sf-submit"); btn.disabled = true;
      try {
        const res = await api("POST", targetPath + "/shares", payload);
        shares.unshift(res.share); draw();
        modal.querySelector("#share-form").reset(); modal.querySelector("#sf-custom-wrap").hidden = true;
        f.shareCount = (f.shareCount || 0) + 1;
        toast("分享链接已创建", "ok");
      } catch (err) { showFormError(err.message); } finally { btn.disabled = false; }
    });
    itemsEl.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-sact]"); if (!btn) return;
      const item = btn.closest(".share-item"), s = shares.find((x) => x.id === item.dataset.id); if (!s) return;
      const act = btn.dataset.sact;
      try {
        if (act === "copy") copyToClipboard(s.url, "分享链接已复制");
        else if (act === "copy-direct") copyToClipboard(s.directUrl, s.type === "folder" ? "打包下载直链已复制" : "直链已复制（打开即下载）");
        else if (act === "qr") showQr(s.url);
        else if (act === "reveal") {
          const code = item.querySelector(".pw-text");
          if (code.hidden) {
            if (!code.textContent) { const r = await api("POST", "/api/shares/" + s.id + "/reveal"); code.textContent = r.password || "（无密码）"; }
            code.hidden = false; btn.textContent = "隐藏密码";
          } else { code.hidden = true; btn.textContent = "查看密码"; }
        } else if (act === "toggle") {
          const r = await api("PATCH", "/api/shares/" + s.id, { disabled: !s.disabled });
          Object.assign(s, r.share); draw(); toast(s.disabled ? "链接已停用" : "链接已重新启用", "ok");
        } else if (act === "delete") {
          const ok = await confirmDialog({ title: "删除分享链接", message: "删除后这条链接将立即失效，已经发给别人的链接也无法再打开。", confirmText: "删除链接", danger: true });
          if (!ok) return;
          await api("DELETE", "/api/shares/" + s.id);
          shares = shares.filter((x) => x.id !== s.id); draw();
          f.shareCount = Math.max(0, (f.shareCount || 1) - 1);
          toast("分享链接已删除", "ok");
        }
      } catch (err) { toast(err.message, "error"); }
    });
    try { const data = await api("GET", targetPath + "/shares"); shares = data.shares || []; draw(); }
    catch (err) { itemsEl.innerHTML = '<div class="empty-mini">' + esc(err.message) + "</div>"; }
  }
  async function showQr(url) {
    try { await loadVendor("qrcode.js"); }
    catch (e) { toast("二维码组件加载失败", "error"); return; }
    let svg = "";
    try {
      const qr = window.qrcode(0, "M"); qr.addData(url); qr.make();
      const n = qr.getModuleCount(), margin = 4, size = n + margin * 2;
      let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += "M" + (c + margin) + " " + (r + margin) + "h1v1h-1z";
      svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + " " + size + '" shape-rendering="crispEdges"><rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#0b1020"/></svg>';
    } catch (e) { toast("二维码生成失败", "error"); return; }
    const m = openModal({
      title: "分享二维码", size: "",
      body: '<div class="qr-wrap"><div class="qr-box">' + svg + '</div><div class="qr-url">' + esc(url) + '</div><p class="qr-tip">用手机扫码即可打开这条分享链接</p><button class="btn btn-sm" type="button" id="qr-copy">' + icon("copy") + ' 复制链接</button></div>',
    });
    m.overlay.querySelector("#qr-copy").addEventListener("click", () => copyToClipboard(url, "分享链接已复制"));
  }

  // ============================================================
  // 分享链接管理视图
  // ============================================================
  async function showSharesView() {
    updateTopbarForView();
    setViewLoading("正在加载分享链接…");
    try { const data = await api("GET", "/api/shares"); S.shares = data.shares || []; } catch (e) { $("#view").innerHTML = errorState(e.message); return; }
    if (S.view !== "shares") return;
    renderSharesView();
  }
  function renderSharesView() {
    if (S.view !== "shares") return;
    const shares = S.shares || [];
    const active = shares.filter((s) => s.status === "active").length;
    $("#view-sub").textContent = "共 " + shares.length + " 条 · " + active + " 条有效";
    if (!shares.length) {
      $("#view").innerHTML = '<div class="empty"><div class="empty-ico">' + icon("link") + "</div><h3>还没有分享链接</h3><p>在文件或文件夹上点击「分享」，就能创建一条带密码、有效期和次数限制的分享链接</p><a class=\"btn btn-primary\" href=\"#/files\">去选择文件</a></div>";
      return;
    }
    const statusText = { active: "有效", expired: "已过期", disabled: "已停用", exhausted: "次数用完" };
    $("#view").innerHTML = '<div class="view-head"><h2>全部分享</h2><p>' + active + " 条有效 / 共 " + shares.length + ' 条</p></div><div class="share-cards">' + shares.map((s) => {
      const isFolder = s.type === "folder";
      const tgt = (isFolder ? s.folder : s.file) || { name: isFolder ? "文件夹" : "文件", deleted: true };
      const v = isFolder ? { thumbClass: "c-folder", icon: "folder", ext: "文件夹" } : fileVisual({ name: tgt.name, previewKind: tgt.previewKind || "none", mime: "" });
      const deletedPill = tgt.deleted ? (isFolder ? ' <span class="status-pill status-disabled">文件夹已删除</span>' : ' <span class="status-pill status-disabled">文件在回收站</span>') : "";
      const sub = isFolder
        ? "文件夹" + (tgt.fileCount != null ? " · " + tgt.fileCount + " 个文件" : "") + " · 创建于 " + fmtDateTime(s.createdAt)
        : fmtSize(tgt.size) + " · " + esc(v.ext) + " · 创建于 " + fmtDateTime(s.createdAt);
      return '<div class="share-card-row">' +
        '<div class="scr-top"><span class="scr-ico ' + v.thumbClass + '">' + icon(v.icon) + "</span>" +
        '<div class="scr-file"><div class="scr-name">' + esc(tgt.name) + deletedPill + '</div><div class="scr-sub">' + sub + "</div></div>" +
        '<span class="status-pill status-' + s.status + '">' + statusText[s.status] + "</span></div>" +
        '<div class="scr-bottom"><code class="scr-url">' + esc(s.url) + "</code>" +
        '<span class="scr-stat">访问 ' + s.viewCount + " · 下载 " + s.downloadCount + (s.maxDownloads ? "/" + s.maxDownloads : "") + (s.expiresAt ? " · " + fmtDateTime(s.expiresAt) + " 到期" : "") + "</span>" +
        '<div class="scr-actions"><button type="button" data-action="sh-copy" data-id="' + s.id + '">' + icon("copy") + ' 复制</button><button type="button" data-action="sh-open" data-id="' + s.id + '">' + icon("eye") + ' 打开</button><button type="button" data-action="sh-toggle" data-id="' + s.id + '">' + (s.disabled ? "启用" : "停用") + '</button><button type="button" class="danger" data-action="sh-delete" data-id="' + s.id + '">' + icon("trash") + " 删除</button></div></div></div>";
    }).join("") + "</div>";
  }
  async function toggleShareFromList(id) {
    const s = S.shares.find((x) => x.id === id); if (!s) return;
    const r = await api("PATCH", "/api/shares/" + id, { disabled: !s.disabled });
    Object.assign(s, r.share); renderSharesView();
    toast(s.disabled ? "链接已停用" : "链接已重新启用", "ok");
  }
  async function deleteShareFromList(id) {
    const ok = await confirmDialog({ title: "删除分享链接", message: "删除后这条链接将立即失效，已经发给别人的链接也无法再打开。", confirmText: "删除链接", danger: true });
    if (!ok) return;
    await api("DELETE", "/api/shares/" + id);
    S.shares = S.shares.filter((x) => x.id !== id);
    renderSharesView();
    toast("分享链接已删除", "ok");
  }

  // ============================================================
  // 设置视图
  // ============================================================
  async function showSettingsView() {
    updateTopbarForView();
    const me = S.me;
    const themeOpts = [
      { key: "dark", name: "深色", sub: "默认 · 适合夜间" }, { key: "light", name: "浅色", sub: "明亮清爽" }, { key: "auto", name: "跟随系统", sub: "自动切换" },
    ];
    $("#view").innerHTML = '<div class="settings-stack">' +
      '<div class="panel"><div class="panel-head"><div class="p-ico-box">' + icon("user") + '</div><div><h3 class="panel-title">个人资料</h3><p class="panel-desc">修改显示名称，登录用户名不可更改</p></div></div>' +
      '<div class="panel-body"><div class="profile-row"><div class="avatar lg">' + esc(initialOf(me.displayName || me.username)) + '</div><div class="profile-info"><div class="profile-name">' + esc(me.displayName || me.username) + '</div><div class="profile-sub">@' + esc(me.username) + " · " + (me.isAdmin ? "管理员" : "普通用户") + " · 已用 " + fmtSize(me.usedBytes) + (me.quotaBytes > 0 ? " / " + fmtSize(me.quotaBytes) : "") + "</div></div></div>" +
      '<form id="profile-form" class="profile-form"><div class="field"><label>显示名称</label><input class="input" id="pf-name" value="' + esc(me.displayName || "") + '" maxlength="40" required></div><button class="btn btn-primary" type="submit">保存</button></form></div></div>' +

      '<div class="panel"><div class="panel-head"><div class="p-ico-box">' + icon("shield") + '</div><div><h3 class="panel-title">修改密码</h3><p class="panel-desc">修改后其它设备上的登录会全部失效</p></div></div>' +
      '<form id="password-form" class="panel-body"><div class="field-row"><div class="field"><label>当前密码</label><input class="input" id="pw-current" type="password" autocomplete="current-password" required></div><div class="field"><label>新密码</label><input class="input" id="pw-new" type="password" autocomplete="new-password" minlength="6" placeholder="至少 6 位" required></div></div><div class="field-row"><div class="field"><label>确认新密码</label><input class="input" id="pw-confirm" type="password" autocomplete="new-password" minlength="6" required></div><div></div></div><div class="form-error" id="pw-error" hidden></div><button class="btn btn-primary" type="submit">更新密码</button></form></div>' +

      '<div class="panel"><div class="panel-head"><div class="p-ico-box">' + icon("sun") + '</div><div><h3 class="panel-title">外观主题</h3><p class="panel-desc">选择你喜欢的界面风格</p></div></div><div class="panel-body"><div class="theme-options">' +
      themeOpts.map((t) => '<button type="button" class="theme-opt' + (S.themePref === t.key ? " active" : "") + '" data-action="theme" data-theme="' + t.key + '"><div class="theme-swatch ' + t.key + '"></div><div><div class="theme-opt-name">' + t.name + '</div><div class="theme-opt-sub">' + t.sub + "</div></div></button>").join("") +
      "</div></div></div>" +

      '<div class="panel"><div class="panel-head"><div class="p-ico-box">' + icon("key") + '</div><div><h3 class="panel-title">API 令牌</h3><p class="panel-desc">在脚本或命令行里上传文件时，用令牌代替登录</p></div></div><div class="panel-body">' +
      '<pre class="code-block">curl -T ./report.zip \\\n  -H "Authorization: Bearer &lt;你的令牌&gt;" \\\n  "' + esc(location.origin) + '/api/v1/upload?name=report.zip&share=1"</pre>' +
      '<div class="token-new" id="token-new" hidden></div>' +
      '<form id="token-form" class="token-create"><input class="input" id="token-name" maxlength="40" placeholder="令牌名称，例如：我的 MacBook" required><button class="btn btn-primary" type="submit">' + icon("plus") + ' 生成令牌</button></form>' +
      '<div id="token-list"><div class="empty-mini">加载中…</div></div></div></div>' +

      '<div class="panel"><div class="panel-head"><div class="p-ico-box">' + icon("info") + '</div><div><h3 class="panel-title">关于 OmniShare</h3><p class="panel-desc">自托管的全能文件分享站</p></div></div><div class="panel-body" style="color:var(--muted);line-height:1.8">版本 v1.0.0 · 数据存储在你自己的服务器上 · 单文件断点续传 · 15+ 格式在线预览 · 分享链接独立管理<br>支持多用户与配额、分块断点续传、分享链接管理、回收站、统计后台与开放 API。</div></div>' +
      "</div>";

    const pf = $("#profile-form");
    pf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = $("#pf-name").value.trim(); if (!name) return;
      try {
        const res = await api("PATCH", "/api/auth/profile", { displayName: name });
        S.me = Object.assign({}, S.me, res.user); renderSidebar(); toast("显示名称已保存", "ok"); showSettingsView();
      } catch (err) { toast(err.message, "error"); }
    });
    const pwf = $("#password-form");
    pwf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("#pw-error"); errEl.hidden = true;
      const cur = $("#pw-current").value, next = $("#pw-new").value, confirm = $("#pw-confirm").value;
      if (next.length < 6) { errEl.textContent = "新密码至少 6 位"; errEl.hidden = false; return; }
      if (next !== confirm) { errEl.textContent = "两次输入的新密码不一致"; errEl.hidden = false; return; }
      try {
        await api("POST", "/api/auth/password", { current: cur, next: next });
        pwf.reset(); toast("密码已更新，其它设备已退出登录", "ok");
      } catch (err) { errEl.textContent = err.message; errEl.hidden = false; }
    });
    const tf = $("#token-form");
    tf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = $("#token-name").value.trim(); if (!name) return;
      try {
        const res = await api("POST", "/api/tokens", { name: name });
        S.newToken = { token: res.token };
        tf.reset(); toast("令牌已生成", "ok");
        await loadTokens();
      } catch (err) { toast(err.message, "error"); }
    });
    await loadTokens();
  }
  async function loadTokens() {
    try { const d = await api("GET", "/api/tokens"); S.tokens = d.tokens || []; } catch (e) { S.tokens = []; }
    renderTokens();
  }
  function renderTokens() {
    const list = $("#token-list"), box = $("#token-new");
    if (!list || !box) return;
    if (S.newToken) {
      box.hidden = false;
      box.innerHTML = '<div class="token-new-label">令牌已生成，请立即复制保存 —— 关闭页面后将无法再次查看完整令牌</div><div class="token-new-value"><code>' + esc(S.newToken.token) + '</code><button class="btn btn-sm" type="button" data-action="copy-token">' + icon("copy") + " 复制</button></div>";
    } else box.hidden = true;
    const tokens = S.tokens || [];
    list.innerHTML = tokens.length
      ? tokens.map((t) => '<div class="token-row"><span class="token-ico">' + icon("key") + '</span><div class="token-meta"><div class="token-name">' + esc(t.name) + '</div><div class="token-sub">' + esc(t.prefix) + " · 创建于 " + fmtDate(t.createdAt) + (t.lastUsedAt ? " · 最近使用 " + fmtDate(t.lastUsedAt) : " · 尚未使用") + '</div></div><button class="btn btn-sm btn-danger" type="button" data-action="token-delete" data-id="' + t.id + '">删除</button></div>').join("")
      : '<div class="empty-mini">还没有 API 令牌。脚本上传时用令牌代替登录，权限与你的账号一致。</div>';
  }
  async function deleteToken(id) {
    const ok = await confirmDialog({ title: "删除 API 令牌", message: "删除后使用该令牌的脚本将立即失效，无法恢复。", confirmText: "删除令牌", danger: true });
    if (!ok) return;
    await api("DELETE", "/api/tokens/" + id);
    toast("令牌已删除", "ok");
    await loadTokens();
  }

  // ============================================================
  // 管理后台
  // ============================================================
  const ADMIN_TABS = [{ key: "users", label: "用户管理" }, { key: "settings", label: "站点设置" }, { key: "overview", label: "数据概览" }, { key: "audit", label: "审计日志" }];
  const ACTION_LABELS = {
    "site.setup": "初始化站点", "auth.login": "登录", "auth.register": "注册", "auth.password": "修改密码", "auth.profile": "修改资料",
    "file.upload": "上传文件", "file.trash": "移入回收站", "file.trash.empty": "清空回收站", "file.delete": "彻底删除", "file.restore": "恢复文件",
    "share.create": "创建分享", "share.delete": "删除分享", "admin.user.create": "新建用户", "admin.user.update": "修改用户", "admin.user.delete": "删除用户",
    "admin.settings": "更新站点设置", "token.create": "创建 API 令牌",
  };
  async function showAdminView() {
    if (!S.me || !S.me.isAdmin) { toast("需要管理员权限", "error"); location.hash = "#/files"; return; }
    updateTopbarForView();
    const tab = S.adminTab || "users";
    $("#view").innerHTML = '<div class="tabs">' + ADMIN_TABS.map((t) => '<button type="button" class="tab-btn' + (t.key === tab ? " active" : "") + '" data-action="admin-tab" data-tab="' + t.key + '">' + t.label + '</button>').join("") + '</div><div id="admin-content"></div>';
    await loadAdminTab(tab);
  }
  async function switchAdminTab(tab) {
    S.adminTab = tab;
    if (tab === "audit") S.adminAuditPage = 1;
    $$(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    await loadAdminTab(tab);
  }
  async function loadAdminTab(tab) {
    const box = $("#admin-content"); if (!box) return;
    box.innerHTML = '<div class="empty" style="padding:40px 0"><span class="pv-spinner"></span></div>';
    try {
      if (tab === "users") { const d = await api("GET", "/api/admin/users"); S.adminUsers = d.users || []; renderAdminUsers(); }
      else if (tab === "settings") { const d = await api("GET", "/api/admin/settings"); S.adminSettings = d.settings; renderAdminSettings(); }
      else if (tab === "overview") { S.adminOverview = await api("GET", "/api/admin/overview"); renderAdminOverview(); }
      else if (tab === "audit") { S.adminAudit = await api("GET", "/api/admin/audit?page=" + (S.adminAuditPage || 1)); renderAdminAudit(); }
    } catch (e) { box.innerHTML = errorState(e.message); }
  }
  function adminUserRow(u) {
    const used = Number(u.usedBytes) || 0, quota = Number(u.quotaBytes) || 0;
    const pct = quota > 0 ? Math.min(100, (used / quota) * 100) : 0;
    return "<tr>" +
      '<td><div class="table-user"><div class="avatar">' + esc(initialOf(u.displayName || u.username)) + '</div><div><div class="tu-name">' + esc(u.displayName || u.username) + (u.id === S.me.id ? ' <span class="role-pill">我</span>' : "") + '</div><div class="tu-sub">@' + esc(u.username) + "</div></div></div></td>" +
      '<td><span class="role-pill' + (u.isAdmin ? " admin" : "") + '">' + (u.isAdmin ? "管理员" : "用户") + "</span></td>" +
      '<td><div class="usage-mini"><div class="usage-mini-text">' + fmtSize(used) + " / " + (quota > 0 ? fmtSize(quota) : "不限") + (u.quotaIsDefault ? " · 默认" : "") + '</div><div class="usage-mini-bar"><i class="' + (pct > 90 ? "warn" : "") + '" style="width:' + pct.toFixed(1) + '%"></i></div></div></td>' +
      "<td>" + (u.fileCount || 0) + "</td>" +
      "<td>" + (u.disabled ? '<span class="status-off">已停用</span>' : '<span class="status-normal">正常</span>') + "</td>" +
      '<td style="font-size:12px;color:var(--muted);white-space:nowrap">' + (u.lastLoginAt ? fmtDate(u.lastLoginAt) : "从未登录") + "</td>" +
      '<td><div class="row-actions-cell"><button type="button" data-action="admin-user-edit" data-id="' + u.id + '">编辑</button>' + (u.id === S.me.id ? "" : '<button type="button" class="danger" data-action="admin-user-delete" data-id="' + u.id + '">删除</button>') + "</div></td></tr>";
  }
  function renderAdminUsers() {
    const box = $("#admin-content"); if (!box) return;
    const users = S.adminUsers || [];
    box.innerHTML = '<div class="view-head"><h2>用户 <span style="color:var(--muted);font-weight:500">' + users.length + '</span></h2><div class="spacer"></div><button class="btn btn-primary btn-sm" type="button" data-action="admin-user-new">' + icon("plus") + ' 新建用户</button></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>用户</th><th>角色</th><th>存储占用</th><th>文件数</th><th>状态</th><th>最近登录</th><th></th></tr></thead><tbody>' + users.map(adminUserRow).join("") + "</tbody></table></div>";
  }
  function openUserModal(user) {
    const editing = !!user;
    const quotaGB = user ? (user.quotaIsDefault ? "" : (Number(user.quotaBytes) === 0 ? "0" : String(+(user.quotaBytes / 1073741824).toFixed(3)))) : "";
    const body = '<form id="user-form" autocomplete="off">' +
      '<div class="field-row"><div class="field"><label>用户名</label><input class="input" name="username" value="' + esc(user ? user.username : "") + '"' + (editing ? " disabled" : "") + ' maxlength="24" placeholder="2–24 位" required></div>' +
      '<div class="field"><label>显示名称</label><input class="input" name="displayName" value="' + esc(user ? user.displayName : "") + '" maxlength="40" placeholder="可选"></div></div>' +
      '<div class="field-row"><div class="field"><label>' + (editing ? "重置密码（留空则不修改）" : "初始密码") + '</label><input class="input" name="password" type="password" autocomplete="new-password" minlength="6" placeholder="至少 6 位"' + (editing ? "" : " required") + "></div>" +
      '<div class="field"><label>角色</label><select class="input" name="role"><option value="user"' + (!user || !user.isAdmin ? " selected" : "") + '>普通用户</option><option value="admin"' + (user && user.isAdmin ? " selected" : "") + ">管理员</option></select></div></div>" +
      '<div class="field"><label>存储配额（GB）</label><input class="input" name="quota" value="' + quotaGB + '" placeholder="留空 = 跟随站点默认配额"><div class="hint">留空表示使用站点默认配额；填 0 表示不限制；支持小数，例如 0.5 表示 512 MB</div></div>' +
      (editing && user.id !== S.me.id ? '<div class="field"><label class="switch"><input type="checkbox" name="disabled"' + (user.disabled ? " checked" : "") + '><span class="track"></span><span>停用该账号（禁止登录）</span></label></div>' : "") +
      '<div class="form-error" data-err hidden></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px"><button type="button" class="btn" data-modal-close>取消</button><button class="btn btn-primary" type="submit">' + (editing ? "保存修改" : "创建用户") + "</button></div></form>";
    const m = openModal({ title: editing ? "编辑用户" : "新建用户", body: body });
    const form = m.overlay.querySelector("#user-form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = form.querySelector("[data-err]"); err.hidden = true;
      const fd = new FormData(form);
      const quotaRaw = String(fd.get("quota") || "").trim();
      let quotaBytes = null;
      if (quotaRaw !== "") {
        const g = Number(quotaRaw);
        if (!Number.isFinite(g) || g < 0) { err.textContent = "配额需为不小于 0 的数字"; err.hidden = false; return; }
        quotaBytes = Math.round(g * 1073741824);
      }
      const payload = { displayName: String(fd.get("displayName") || "").trim() || undefined, role: fd.get("role") === "admin" ? "admin" : "user", quotaBytes: quotaBytes };
      const pwd = String(fd.get("password") || "");
      if (pwd) payload.password = pwd;
      try {
        if (editing) {
          if (user.id !== S.me.id) payload.disabled = !!fd.get("disabled");
          await api("PATCH", "/api/admin/users/" + user.id, payload);
          toast("用户已更新", "ok");
        } else {
          payload.username = String(fd.get("username") || "").trim(); payload.password = pwd;
          await api("POST", "/api/admin/users", payload);
          toast("用户已创建", "ok");
        }
        closeModal(m);
        const d = await api("GET", "/api/admin/users"); S.adminUsers = d.users || []; renderAdminUsers();
      } catch (e2) { err.textContent = e2.message; err.hidden = false; }
    });
  }
  async function adminDeleteUser(id) {
    const u = (S.adminUsers || []).find((x) => x.id === id); if (!u) return;
    const ok = await confirmDialog({ title: "删除用户", message: "确定删除用户 <strong>" + esc(u.username) + "</strong> 吗？<br>TA 的 <strong>" + (u.fileCount || 0) + "</strong> 个文件、全部分享链接与令牌都会被永久删除，<strong>无法恢复</strong>。", confirmText: "删除用户", danger: true });
    if (!ok) return;
    await api("DELETE", "/api/admin/users/" + id);
    toast("用户已删除", "ok");
    const d = await api("GET", "/api/admin/users"); S.adminUsers = d.users || []; renderAdminUsers();
  }
  function renderAdminSettings() {
    const box = $("#admin-content"); if (!box) return;
    const s = S.adminSettings || {};
    const GB = 1073741824, MB = 1048576;
    const num = (v) => +(Number(v) / 1).toFixed(3);
    box.innerHTML = '<form id="site-settings" class="settings-stack" style="max-width:760px">' +
      '<div class="panel"><div class="panel-head"><div class="p-ico-box">' + icon("settings") + '</div><div><h3 class="panel-title">基础设置</h3><p class="panel-desc">站点名称、注册方式</p></div></div><div class="panel-body">' +
      '<div class="field"><label>站点名称</label><input class="input" name="siteName" value="' + esc(s.siteName || "") + '" maxlength="40" required></div>' +
      '<div class="field"><label class="switch"><input type="checkbox" name="allowRegistration"' + (s.allowRegistration ? " checked" : "") + '><span class="track"></span><span>开放注册（任何人都可以注册账号）</span></label><div class="hint">关闭后只有管理员能在「用户管理」里创建账号。</div></div>' +
      '<div class="field"><label>邀请码（可选）</label><input class="input" name="inviteCode" value="' + esc(s.inviteCode || "") + '" maxlength="32" placeholder="留空表示注册时不需要邀请码"><div class="hint">开启注册时，新用户必须填写正确的邀请码才能注册。</div></div>' +
      "</div></div>" +
      '<div class="panel"><div class="panel-head"><div class="p-ico-box">' + icon("upload") + '</div><div><h3 class="panel-title">上传与配额</h3><p class="panel-desc">修改后立即生效，无需重启服务</p></div></div><div class="panel-body">' +
      '<div class="field-row"><div class="field"><label>单文件大小上限（MB）</label><input class="input" name="maxUploadMB" type="number" min="1" step="1" value="' + num(Number(s.maxUploadBytes) / MB) + '" required></div>' +
      '<div class="field"><label>新用户默认配额（GB）</label><input class="input" name="defaultQuotaGB" type="number" min="0" step="0.1" value="' + num(Number(s.defaultQuotaBytes) / GB) + '" required><div class="hint">填 0 表示不限制总空间</div></div></div>' +
      '<div class="field-row"><div class="field"><label>回收站保留天数</label><input class="input" name="trashRetentionDays" type="number" min="1" max="3650" value="' + Number(s.trashRetentionDays) + '" required></div>' +
      '<div class="field"><label>上传分块大小（MB）</label><input class="input" name="chunkSizeMB" type="number" min="0.25" max="64" step="0.25" value="' + num(Number(s.chunkSize) / MB) + '" required><div class="hint">仅影响之后新开始的上传任务；使用对象存储（S3）时每块至少 5 MB</div></div></div>' +
      '</div></div><div><button class="btn btn-primary" type="submit">保存设置</button></div></form>';
    const form = box.querySelector("#site-settings");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const payload = {
        siteName: String(fd.get("siteName") || "").trim(),
        allowRegistration: !!fd.get("allowRegistration"),
        inviteCode: String(fd.get("inviteCode") || "").trim(),
        maxUploadBytes: Math.round(Number(fd.get("maxUploadMB")) * MB),
        defaultQuotaBytes: Math.round(Number(fd.get("defaultQuotaGB")) * GB),
        trashRetentionDays: Math.round(Number(fd.get("trashRetentionDays"))),
        chunkSize: Math.round(Number(fd.get("chunkSizeMB")) * MB),
      };
      try {
        await api("PUT", "/api/admin/settings", payload);
        S.adminSettings = Object.assign({}, s, payload);
        if (payload.siteName !== S.site.name) { S.site.name = payload.siteName; renderSidebar(); }
        S.site.trashRetentionDays = payload.trashRetentionDays;
        toast("站点设置已保存", "ok");
      } catch (err) { toast(err.message, "error"); }
    });
  }
  function auditRowHtml(a) {
    return '<div class="audit-row"><span class="audit-time">' + fmtDateTime(a.createdAt) + '</span><span class="audit-user">' + esc(a.username || "系统") + '</span><span class="audit-detail" title="' + esc(ACTION_LABELS[a.action] || a.action || "") + '">' + esc(a.detail || ACTION_LABELS[a.action] || a.action || "") + '</span><span class="audit-ip">' + esc(a.ip || "") + "</span></div>";
  }
  function renderAdminOverview() {
    const box = $("#admin-content"); if (!box) return;
    const o = S.adminOverview; const t = o.totals;
    const cards = [["用户数", t.users], ["文件总数", t.files], ["存储用量", fmtSize(t.storage)], ["下载次数", t.downloads], ["有效分享", t.activeShares + " / " + t.shares], ["磁盘可用", t.disk ? fmtSize(t.disk.available) : "—"]];
    box.innerHTML = '<div class="admin-stats">' + cards.map((c) => '<div class="as-card"><div class="as-num">' + esc(String(c[1])) + '</div><div class="as-label">' + c[0] + "</div></div>").join("") + "</div>" +
      '<div class="admin-cols"><div class="panel"><div class="panel-head"><div class="p-ico-box">' + icon("users") + '</div><div><h3 class="panel-title">用户空间占用</h3></div></div><div class="panel-body"><div class="mini-list">' +
      (o.users || []).map((u) => {
        const quota = Number(u.quotaBytes) || 0, pct = quota > 0 ? Math.min(100, (u.usedBytes / quota) * 100) : 0;
        return '<div class="mini-item"><div class="avatar" style="width:30px;height:30px;border-radius:9px;font-size:12px">' + esc(initialOf(u.displayName || u.username)) + '</div><div class="mi-main"><div class="mi-title">' + esc(u.displayName || u.username) + ' <span style="font-weight:400;color:var(--muted)">@' + esc(u.username) + '</span></div><div class="usage-mini-bar" style="margin-top:6px"><i class="' + (pct > 90 ? "warn" : "") + '" style="width:' + pct.toFixed(1) + '%"></i></div></div><span class="mi-num">' + fmtSize(u.usedBytes) + " / " + (quota > 0 ? fmtSize(quota) : "不限") + "</span></div>";
      }).join("") + "</div></div></div>" +
      '<div class="panel"><div class="panel-head"><div class="p-ico-box">' + icon("download") + '</div><div><h3 class="panel-title">下载排行</h3></div></div><div class="panel-body"><div class="mini-list">' +
      (o.topFiles && o.topFiles.length ? o.topFiles.map((f) => '<div class="mini-item"><div class="mi-main"><div class="mi-title">' + esc(f.name) + '</div><div class="mi-sub">@' + esc(f.username) + " · " + fmtSize(f.size) + '</div></div><span class="mi-num">' + f.downloadCount + " 次下载</span></div>").join("") : '<div class="empty-mini">还没有下载数据</div>') +
      "</div></div></div></div>" +
      '<div class="panel" style="margin-top:16px"><div class="panel-head"><div class="p-ico-box">' + icon("clock") + '</div><div><h3 class="panel-title">最近操作</h3></div></div><div class="panel-body"><div class="audit-list">' +
      (o.recentAudit && o.recentAudit.length ? o.recentAudit.map(auditRowHtml).join("") : '<div class="empty-mini">暂无操作记录</div>') + "</div></div></div>";
  }
  function renderAdminAudit() {
    const box = $("#admin-content"); if (!box) return;
    const d = S.adminAudit || { items: [], page: 1, pages: 1, total: 0 };
    box.innerHTML = '<div class="table-wrap"><table class="data-table"><thead><tr><th>时间</th><th>用户</th><th>操作</th><th>详情</th><th>IP</th></tr></thead><tbody>' +
      (d.items.length ? d.items.map((a) => '<tr><td style="white-space:nowrap;color:var(--muted);font-size:12px">' + fmtDateTime(a.createdAt) + "</td><td>" + esc(a.username || "系统") + '</td><td style="white-space:nowrap">' + esc(ACTION_LABELS[a.action] || a.action) + '</td><td style="max-width:420px;word-break:break-all">' + esc(a.detail || "") + '</td><td style="font-family:var(--mono);font-size:11px;color:var(--faint)">' + esc(a.ip || "") + "</td></tr>").join("") : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:30px">暂无日志</td></tr>') +
      '</tbody></table></div><div class="pager"><button type="button" class="pager-btn" data-action="admin-audit-page" data-page="' + (d.page - 1) + '"' + (d.page <= 1 ? " disabled" : "") + ">" + icon("chevronLeft") + '</button><span class="pager-text">第 ' + d.page + " / " + d.pages + ' 页 · 共 ' + d.total + ' 条</span><button type="button" class="pager-btn" data-action="admin-audit-page" data-page="' + (d.page + 1) + '"' + (d.page >= d.pages ? " disabled" : "") + ">" + icon("chevronRight") + "</button></div>";
  }

  // ============================================================
  // 视图事件委托
  // ============================================================
  async function onViewClick(e) {
    const el = e.target.closest("[data-action]");
    if (!el) {
      // 点击卡片/行本身：文件夹进入，文件直接预览
      if (e.target.closest("button, a, label, input")) return;
      const folderEl = e.target.closest(".folder-card[data-folder-id], .folder-row[data-folder-id]");
      if (folderEl) { navigateFolder(folderEl.dataset.folderId); return; }
      const card = e.target.closest(".file-card[data-id], .file-row[data-id]");
      if (card && S.view !== "trash") { const ff = findFile(card.dataset.id); if (ff) openPreview(ff); }
      return;
    }
    const action = el.dataset.action, id = el.dataset.id;
    const f = id ? findFile(id) : null;
    try {
      switch (action) {
        case "new-folder": newFolderModal(S.folderId); break;
        case "open-folder": navigateFolder(el.dataset.folderId || el.dataset.id || null); break;
        case "folder-up": { const n = (S.folderPath || []).length; navigateFolder(n >= 2 ? S.folderPath[n - 2].id : null); break; }
        case "folder-menu": e.stopPropagation(); { const fo = findFolder(el.dataset.folderId); if (fo) openFolderMenu(fo, el); } break;
        case "share-folder": { const fo = findFolder(el.dataset.folderId); if (fo) await openShareModal(fo, "folder"); break; }
        case "filter": if (S.query.kind === el.dataset.kind) return; S.query.kind = el.dataset.kind; S.page = 1; await reloadFilesView(); break;
        case "sort-dir": S.query.order = S.query.order === "asc" ? "desc" : "asc"; S.page = 1; await reloadFilesView(); break;
        case "layout": setLayout(el.dataset.layout); break;
        case "page": { const p = Number(el.dataset.page); if (p < 1 || p > S.pages || p === S.page) return; S.page = p; await reloadFilesView(); break; }
        case "reload": location.reload(); break;
        case "upload": $("#file-input").click(); break;
        case "preview": if (f) openPreview(f); break;
        case "share": if (f) openShareModal(f); break;
        case "download": if (f) triggerDownload(f); break;
        case "star": if (f) await toggleStar(f); break;
        case "menu": e.stopPropagation(); if (f) openFileMenu(f, el); break;
        case "restore": if (f) await restoreFile(f); break;
        case "permanent": if (f) await permanentDelete(f); break;
        case "bulk": await handleBulk(el.dataset.bulk); break;
        case "upload-pause": UM.pause(el.dataset.key); break;
        case "upload-resume": UM.resume(el.dataset.key); break;
        case "upload-cancel": UM.cancel(el.dataset.key); break;
        case "upload-retry": UM.retry(el.dataset.key); break;
        case "upload-remove": UM.remove(el.dataset.key); break;
        case "upload-choose": UM.chooseFile(el.dataset.key); break;
        case "sh-copy": { const s = S.shares.find((x) => x.id === id); if (s) copyToClipboard(s.url, "分享链接已复制"); break; }
        case "sh-open": { const s = S.shares.find((x) => x.id === id); if (s) window.open(s.url, "_blank", "noopener"); break; }
        case "sh-toggle": await toggleShareFromList(id); break;
        case "sh-delete": await deleteShareFromList(id); break;
        case "theme": setThemePref(el.dataset.theme); break;
        case "copy-token": if (S.newToken) copyToClipboard(S.newToken.token, "令牌已复制"); break;
        case "token-delete": await deleteToken(id); break;
        case "admin-tab": await switchAdminTab(el.dataset.tab); break;
        case "admin-user-new": openUserModal(null); break;
        case "admin-user-edit": { const u = (S.adminUsers || []).find((x) => x.id === id); if (u) openUserModal(u); break; }
        case "admin-user-delete": await adminDeleteUser(id); break;
        case "admin-audit-page": { const p = Number(el.dataset.page); if (p < 1) return; S.adminAuditPage = p; await loadAdminTab("audit"); break; }
        default: break;
      }
    } catch (err) { toast(err.message || "操作失败", "error"); }
  }
  async function onViewChange(e) {
    const t = e.target;
    if (t.matches && t.matches('input[data-action="select"]')) {
      const card = t.closest("[data-id]"); if (!card) return;
      if (t.checked) S.selection.add(card.dataset.id); else S.selection.delete(card.dataset.id);
      syncSelectionUI();
    } else if (t.id === "sort-select") {
      S.query.sort = t.value; S.page = 1;
      await reloadFilesView();
    }
  }

  // ============================================================
  // 全局事件与启动
  // ============================================================
  function initStaticUI() {
    $("#auth-logo").innerHTML = logoSvg();
    $("#side-logo").innerHTML = logoSvg();
    $("#side-close").innerHTML = icon("close");
    $("#menu-btn").innerHTML = icon("menu");
    $("#search-ico").innerHTML = icon("search");
    $("#drop-ico").innerHTML = icon("upload");
    $("#upload-btn").innerHTML = icon("upload") + "<span>上传文件</span>";
    $("#view").addEventListener("click", onViewClick);
    $("#view").addEventListener("change", onViewChange);
  }
  function bindGlobalEvents() {
    window.addEventListener("hashchange", route);
    $("#menu-btn").addEventListener("click", openSidebar);
    $("#side-close").addEventListener("click", closeSidebar);
    $("#sidebar-mask").addEventListener("click", closeSidebar);
    $("#side-nav").addEventListener("click", () => setTimeout(closeSidebar, 0));
    $("#theme-btn").addEventListener("click", toggleTheme);
    $("#upload-btn").addEventListener("click", () => $("#file-input").click());
    $("#file-input").addEventListener("change", (e) => { const files = Array.from(e.target.files || []); e.target.value = ""; if (files.length) UM.add(files); });
    $("#user-card").addEventListener("click", (e) => { if (e.target.closest('[data-action="logout"]')) doLogout(); });
    $("#search-input").addEventListener("input", debounce(() => {
      if (!(S.view === "files" || S.view === "starred" || S.view === "trash")) return;
      const v = $("#search-input").value.trim();
      if (v === S.query.q) return;
      S.query.q = v; S.page = 1; reloadFilesView();
    }, 260));
    document.addEventListener("click", (e) => { if (activeMenu && !activeMenu.contains(e.target) && !(e.target.closest && e.target.closest('[data-action="menu"]'))) closeMenu(); });
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (activeMenu) { closeMenu(); return; } if (MODALS.length) closeTopModal(); } });
    window.addEventListener("resize", closeMenu);

    // 拖拽上传
    let dragDepth = 0;
    const hasFiles = (e) => e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") >= 0;
    window.addEventListener("dragenter", (e) => { if (!hasFiles(e) || !S.me) return; e.preventDefault(); dragDepth++; $("#drop-overlay").hidden = false; });
    window.addEventListener("dragover", (e) => { if (!hasFiles(e) || !S.me) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
    window.addEventListener("dragleave", (e) => { if (!hasFiles(e) || !S.me) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $("#drop-overlay").hidden = true; });
    window.addEventListener("drop", (e) => { if (!hasFiles(e) || !S.me) return; e.preventDefault(); dragDepth = 0; $("#drop-overlay").hidden = true; const files = Array.from(e.dataTransfer.files || []); if (files.length) UM.add(files); });

    if (window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      if (mq.addEventListener) mq.addEventListener("change", () => { if (S.themePref === "auto") applyTheme(); });
    }
  }
  async function bootAuth() {
    try {
      const data = await api("GET", "/api/auth/me", null, { authRedirect: false });
      S.site = data.site || S.site;
      if (data.setupRequired) { showAuth("setup"); return; }
      if (!data.user) { showAuth("login"); return; }
      S.me = data.user; enterApp();
    } catch (e) { showAuth("login"); toast("无法连接服务器：" + e.message, "error"); }
  }

  S.themePref = localStorage.getItem("os_theme") || "dark";
  applyTheme();
  initStaticUI();
  bindGlobalEvents();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootAuth); else bootAuth();
})();