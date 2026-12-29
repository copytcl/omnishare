/* OmniShare 在线预览模块
 * 在浏览器端解析文件（Office / ZIP / EPUB 等），服务器只负责发文件与预览库。
 * 用法：OmniPreview.render(container, { kind, name, mime, size, rawUrl, downloadUrl })
 */
(function () {
  "use strict";

  const VENDOR = "/vendor/";
  const scriptCache = Object.create(null);
  const cssCache = Object.create(null);

  function loadScript(name) {
    if (scriptCache[name]) return scriptCache[name];
    scriptCache[name] = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = VENDOR + name;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { delete scriptCache[name]; reject(new Error("预览组件加载失败：" + name)); };
      document.head.appendChild(s);
    });
    return scriptCache[name];
  }

  function loadCss(name) {
    if (cssCache[name]) return;
    cssCache[name] = true;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = VENDOR + name;
    document.head.appendChild(link);
  }

  // ---------- 类型判定（与服务器 server/media.js 保持一致） ----------
  const EXT_KIND = {};
  const reg = (kind, exts) => { for (const e of exts) EXT_KIND[e] = kind; };
  reg("image", ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico", "avif", "jfif", "apng"]);
  reg("heic", ["heic", "heif"]);
  reg("tiff", ["tif", "tiff"]);
  reg("video", ["mp4", "mov", "mkv", "webm", "avi", "m4v", "3gp", "ogv", "flv", "ts", "mts", "m2ts"]);
  reg("audio", ["mp3", "wav", "flac", "ogg", "m4a", "aac", "opus", "weba", "mka", "oga", "wma", "aiff"]);
  reg("pdf", ["pdf"]);
  reg("docx", ["docx"]);
  reg("sheet", ["xlsx", "xls", "xlsm", "ods"]);
  reg("csv", ["csv", "tsv"]);
  reg("pptx", ["pptx"]);
  reg("markdown", ["md", "markdown", "mdx"]);
  reg("json", ["json", "jsonc", "geojson"]);
  reg("zip", ["zip", "jar", "apk", "war"]);
  reg("epub", ["epub"]);
  reg("text", ["txt", "log", "xml", "yml", "yaml", "ini", "cfg", "conf", "toml", "env", "sh", "bash", "zsh", "bat", "cmd", "ps1",
    "js", "mjs", "cjs", "ts", "tsx", "jsx", "css", "scss", "less", "html", "htm", "py", "go", "rs", "java", "c", "h", "cpp",
    "hpp", "cs", "php", "rb", "sql", "vue", "svelte", "srt", "vtt", "ass", "dockerfile", "gitignore", "properties", "gradle",
    "kt", "swift", "lua", "pl", "r", "scala", "dart", "ex", "exs", "erl", "clj", "hs", "tex", "proto", "graphql", "gql", "diff", "patch"]);

  function extOf(name) {
    const base = String(name || "").split(/[\\/]/).pop() || "";
    const i = base.lastIndexOf(".");
    return (i > 0 ? base.slice(i + 1) : base).toLowerCase();
  }

  function previewKind(name, mime) {
    const ext = extOf(name);
    if (EXT_KIND[ext]) return EXT_KIND[ext];
    mime = mime || "";
    if (mime.indexOf("image/") === 0) return "image";
    if (mime.indexOf("video/") === 0) return "video";
    if (mime.indexOf("audio/") === 0) return "audio";
    if (mime === "application/pdf") return "pdf";
    if (mime.indexOf("text/") === 0) return "text";
    return "none";
  }

  const LANG_BY_EXT = {
    js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript", ts: "typescript", tsx: "typescript",
    json: "json", jsonc: "json", geojson: "json", html: "xml", htm: "xml", xml: "xml", svg: "xml", vue: "xml", svelte: "xml",
    css: "css", scss: "scss", less: "less", py: "python", go: "go", rs: "rust", java: "java", c: "c", h: "c", cpp: "cpp",
    hpp: "cpp", cs: "csharp", php: "php", rb: "ruby", sql: "sql", sh: "bash", bash: "bash", zsh: "bash", ps1: "powershell",
    bat: "dos", cmd: "dos", yml: "yaml", yaml: "yaml", ini: "ini", toml: "ini", md: "markdown", markdown: "markdown",
    kt: "kotlin", swift: "swift", lua: "lua", r: "r", scala: "scala", dart: "dart", diff: "diff", patch: "diff", dockerfile: "dockerfile", proto: "protobuf", graphql: "graphql", gql: "graphql",
  };

  // ---------- 小工具 ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function fmtSize(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    if (n < 1073741824) return (n / 1048576).toFixed(1) + " MB";
    return (n / 1073741824).toFixed(2) + " GB";
  }
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function $(sel, root) { return (root || document).querySelector(sel); }

  async function fetchBuf(url) {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) throw new Error("文件读取失败（HTTP " + res.status + "）");
    return res.arrayBuffer();
  }
  async function fetchText(url, maxBytes) {
    const headers = {};
    if (maxBytes) headers.Range = "bytes=0-" + (maxBytes - 1);
    const res = await fetch(url, { credentials: "same-origin", headers });
    if (!res.ok && res.status !== 206) throw new Error("文件读取失败（HTTP " + res.status + "）");
    return res.text();
  }
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename || "download";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
  function showFallback(root, message, opts) {
    root.innerHTML = "";
    const box = el("div", "pv-fallback");
    box.innerHTML = `<div class="pv-fallback-icon">!</div><h3>无法在线预览</h3><p>${esc(message || "该文件类型暂不支持在线预览")}</p>` +
      (opts && (opts.downloadUrl || opts.rawUrl) ? `<a class="pv-btn" href="${esc(opts.downloadUrl || opts.rawUrl)}" download>下载文件</a>` : "");
    root.appendChild(box);
  }

  // ---------- 图片 ----------
  function mountImage(root, src, opts) {
    root.innerHTML = "";
    const wrap = el("div", "pv-image-wrap");
    const img = el("img", "pv-image");
    img.alt = opts.name || "";
    img.src = src;
    img.addEventListener("click", () => wrap.classList.toggle("zoomed"));
    img.addEventListener("error", () => showFallback(root, "图片解码失败，文件可能已损坏或浏览器不支持该格式", opts));
    wrap.appendChild(img);
    root.appendChild(wrap);
    const tip = el("div", "pv-tip", "点击图片可放大 / 恢复");
    root.appendChild(tip);
  }

  async function renderImage(root, opts) { mountImage(root, opts.rawUrl, opts); }

  async function renderHeic(root, opts) {
    await loadScript("heic2any.js");
    const blob = await (await fetch(opts.rawUrl, { credentials: "same-origin" })).blob();
    const out = await window.heic2any({ blob: blob, toType: "image/jpeg", quality: 0.9 });
    const url = URL.createObjectURL(Array.isArray(out) ? out[0] : out);
    mountImage(root, url, opts);
  }

  async function renderTiff(root, opts) {
    await loadScript("utif.js");
    const buf = await fetchBuf(opts.rawUrl);
    const ifds = window.UTIF.decode(buf);
    if (!ifds || !ifds.length) throw new Error("TIFF 解析失败");
    window.UTIF.decodeImage(buf, ifds[0]);
    const rgba = window.UTIF.toRGBA8(ifds[0]);
    const w = ifds[0].width, h = ifds[0].height;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.className = "pv-image";
    canvas.style.cursor = "default";
    const ctx = canvas.getContext("2d");
    const imageData = ctx.createImageData(w, h);
    imageData.data.set(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength));
    ctx.putImageData(imageData, 0, 0);
    root.innerHTML = "";
    const wrap = el("div", "pv-image-wrap");
    wrap.appendChild(canvas);
    root.appendChild(wrap);
  }

  async function renderVideo(root, opts) {
    root.innerHTML = "";
    const wrap = el("div", "pv-video-wrap");
    const video = el("video", "pv-video");
    video.controls = true; video.playsInline = true; video.preload = "metadata";
    video.src = opts.rawUrl;
    video.addEventListener("error", () => showFallback(root, "浏览器无法播放该视频（编码格式可能不受支持），请下载后使用播放器打开", opts));
    wrap.appendChild(video);
    root.appendChild(wrap);
  }

  async function renderAudio(root, opts) {
    root.innerHTML = "";
    const wrap = el("div", "pv-audio-wrap");
    wrap.innerHTML = `
      <div class="pv-audio-disc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></div>
      <div class="pv-audio-name">${esc(opts.name || "音频")}</div>
      <div class="pv-audio-meta">${fmtSize(opts.size)}</div>`;
    const audio = el("audio");
    audio.controls = true; audio.preload = "metadata"; audio.src = opts.rawUrl;
    wrap.appendChild(audio);
    root.appendChild(wrap);
  }

  async function renderPdf(root, opts) {
    root.innerHTML = "";
    const wrap = el("div", "pv-pdf-wrap");
    const frame = el("iframe", "pv-pdf");
    frame.src = opts.rawUrl + "#view=FitH";
    frame.title = opts.name || "PDF 预览";
    const note = el("div", "pv-pdf-note");
    note.innerHTML = `如果 PDF 没有显示，<a href="${esc(opts.rawUrl)}" target="_blank" rel="noopener">在新标签页打开</a> 或下载查看`;
    wrap.appendChild(frame); wrap.appendChild(note);
    root.appendChild(wrap);
  }

  // ---------- 文档（Word / Markdown） ----------
  function mountDoc(root, html) {
    root.innerHTML = "";
    const scroll = el("div", "pv-doc-scroll");
    const doc = el("div", "pv-doc");
    doc.innerHTML = html;
    scroll.appendChild(doc);
    root.appendChild(scroll);
  }

  async function renderDocx(root, opts) {
    await Promise.all([loadScript("mammoth.js"), loadScript("purify.js")]);
    const buf = await fetchBuf(opts.rawUrl);
    const result = await window.mammoth.convertToHtml({ arrayBuffer: buf });
    const clean = window.DOMPurify.sanitize(result.value || "<p>（文档内容为空）</p>", { USE_PROFILES: { html: true } });
    mountDoc(root, clean);
  }

  async function renderMarkdown(root, opts) {
    await Promise.all([loadScript("marked.js"), loadScript("purify.js")]);
    const text = await fetchText(opts.rawUrl, 4 * 1024 * 1024);
    const html = window.marked.parse(text, { gfm: true, breaks: false });
    const clean = window.DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
    mountDoc(root, clean);
  }

  // ---------- 表格（XLSX / XLS / ODS / CSV） ----------
  function buildSheetView(root, workbook, opts) {
    root.innerHTML = "";
    const names = workbook.SheetNames || [];
    if (!names.length) { root.appendChild(el("div", "pv-empty", "工作簿里没有工作表")); return; }
    const wrap = el("div", "pv-sheet");
    const tabs = el("div", "pv-sheet-tabs");
    const meta = el("div", "pv-sheet-meta");
    const tableWrap = el("div", "pv-table-wrap");
    wrap.appendChild(tabs); wrap.appendChild(meta); wrap.appendChild(tableWrap);
    root.appendChild(wrap);

    const MAX_ROWS = 1000, MAX_COLS = 60;
    let active = names[0];

    function show(name) {
      active = name;
      [...tabs.children].forEach((b) => b.classList.toggle("active", b.dataset.name === name));
      tableWrap.innerHTML = "";
      const ws = workbook.Sheets[name];
      let rows = [];
      try { rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "", blankrows: false }); } catch (e) { rows = []; }
      const totalRows = rows.length;
      let cols = 0;
      for (let i = 0; i < Math.min(rows.length, MAX_ROWS); i++) cols = Math.max(cols, Math.min(rows[i].length, MAX_COLS));
      cols = Math.max(cols, 1);
      if (totalRows === 0) { tableWrap.appendChild(el("div", "pv-empty", "空工作表")); meta.textContent = "0 行"; return; }

      const table = el("table", "pv-table");
      const thead = document.createElement("thead");
      const htr = document.createElement("tr");
      htr.appendChild(el("th", "pv-rowhead", "#"));
      for (let c = 0; c < cols; c++) {
        const cell = rows[0][c];
        const th = el("th", "", cell === undefined || cell === null || cell === "" ? "" : String(cell));
        th.title = th.textContent;
        htr.appendChild(th);
      }
      thead.appendChild(htr); table.appendChild(thead);
      const tbody = document.createElement("tbody");
      for (let r = 1; r < Math.min(totalRows, MAX_ROWS); r++) {
        const tr = document.createElement("tr");
        tr.appendChild(el("td", "pv-rowhead", String(r + 1)));
        for (let c = 0; c < cols; c++) {
          const v = rows[r][c];
          const td = el("td", "", v === undefined || v === null ? "" : String(v));
          td.title = td.textContent;
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      tableWrap.appendChild(table);
      const shown = Math.min(totalRows, MAX_ROWS);
      meta.textContent = `${totalRows} 行 × ${cols} 列` + (totalRows > MAX_ROWS ? `（仅显示前 ${MAX_ROWS} 行）` : "") + (cols >= MAX_COLS ? `（最多显示 ${MAX_COLS} 列）` : "") + (shown ? "" : "");
    }

    for (const n of names) {
      const b = el("button", "pv-sheet-tab", n);
      b.type = "button";
      b.dataset.name = n;
      b.addEventListener("click", () => show(n));
      tabs.appendChild(b);
    }
    show(active);
  }

  async function renderSheet(root, opts) {
    await loadScript("xlsx.js");
    const buf = await fetchBuf(opts.rawUrl);
    const wb = window.XLSX.read(new Uint8Array(buf), { type: "array" });
    buildSheetView(root, wb, opts);
  }

  async function renderCsv(root, opts) {
    await loadScript("xlsx.js");
    const text = await fetchText(opts.rawUrl, 16 * 1024 * 1024);
    const wb = window.XLSX.read(text, { type: "string" });
    buildSheetView(root, wb, opts);
  }

  // ---------- 代码 / 文本 / JSON ----------
  function copyText(text, btn) {
    const done = () => { const t = btn.textContent; btn.textContent = "已复制 ✓"; setTimeout(() => { btn.textContent = t; }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, cb) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); cb(); } catch (e) {}
    ta.remove();
  }

  async function mountCode(root, opts, text, lang, truncatedNote) {
    root.innerHTML = "";
    const wrap = el("div", "pv-code-wrap");
    const bar = el("div", "pv-code-bar");
    const lines = text.split("\n").length;
    bar.innerHTML = `<span><span class="pv-code-lang">${esc(lang || "text")}</span> · ${lines} 行 · ${fmtSize(text.length)}${truncatedNote ? " · " + esc(truncatedNote) : ""}</span>`;
    const btn = el("button", "", "复制内容");
    btn.type = "button";
    btn.addEventListener("click", () => copyText(text, btn));
    bar.appendChild(btn);
    const pre = el("pre", "pv-code");
    const code = el("code");
    pre.appendChild(code);
    wrap.appendChild(bar); wrap.appendChild(pre);
    root.appendChild(wrap);

    // 高亮：小文件用 highlight.js，大文件直接原样输出避免卡顿
    if (window.hljs && text.length <= 400_000) {
      try {
        if (lang && window.hljs.getLanguage(lang)) {
          code.innerHTML = window.hljs.highlight(text, { language: lang, ignoreIllegals: true }).value;
        } else if (text.length <= 150_000) {
          code.innerHTML = window.hljs.highlightAuto(text).value;
        } else {
          code.textContent = text;
        }
      } catch (e) { code.textContent = text; }
    } else {
      code.textContent = text;
    }
  }

  async function loadHighlight() {
    await Promise.all([loadScript("hljs.js"), Promise.resolve(loadCss("hljs-dark.css"))]);
  }

  async function renderCode(root, opts) {
    await loadHighlight();
    const ext = extOf(opts.name);
    const lang = LANG_BY_EXT[ext] || "";
    const MAX = 3 * 1024 * 1024;
    let text, note = "";
    if (Number(opts.size) > MAX) {
      text = await fetchText(opts.rawUrl, MAX);
      note = "仅显示前 3 MB";
    } else {
      text = await fetchText(opts.rawUrl);
    }
    await mountCode(root, opts, text, lang, note);
  }

  async function renderJson(root, opts) {
    await loadHighlight();
    const MAX = 3 * 1024 * 1024;
    let text, note = "";
    if (Number(opts.size) > MAX) { text = await fetchText(opts.rawUrl, MAX); note = "仅显示前 3 MB"; }
    else text = await fetchText(opts.rawUrl);
    try {
      const parsed = JSON.parse(text);
      text = JSON.stringify(parsed, null, 2);
    } catch (e) { note = note || "JSON 解析失败，按原文显示"; }
    await mountCode(root, opts, text, "json", note);
  }

  // ---------- ZIP 压缩包 ----------
  async function renderZip(root, opts) {
    await loadScript("jszip.js");
    const buf = await fetchBuf(opts.rawUrl);
    const zip = await window.JSZip.loadAsync(buf);
    const files = Object.keys(zip.files).map((k) => zip.files[k]).filter((f) => !f.dir)
      .sort((a, b) => a.name.localeCompare(b.name));
    const dirs = Object.keys(zip.files).map((k) => zip.files[k]).filter((f) => f.dir).length;

    root.innerHTML = "";
    const wrap = el("div", "pv-zip");
    const head = el("div", "pv-zip-head");
    head.innerHTML = `<span>共 ${files.length} 个文件${dirs ? " · " + dirs + " 个文件夹" : ""}</span><span>点击「预览」可直接查看压缩包里的文件</span>`;
    const list = el("div", "pv-zip-list");
    wrap.appendChild(head); wrap.appendChild(list);
    const preview = el("div", "pv-zip-preview");
    preview.hidden = true;
    preview.innerHTML = `<div class="pv-zip-preview-bar"><span class="pv-zip-preview-name"></span><button class="pv-zip-btn" type="button" data-close>关闭预览</button></div><div class="pv-zip-preview-body"></div>`;
    wrap.appendChild(preview);
    $("[data-close]", preview).addEventListener("click", () => { preview.hidden = true; $(".pv-zip-preview-body", preview).innerHTML = ""; });
    root.appendChild(wrap);

    const MAX_SHOW = 800;
    for (const f of files.slice(0, MAX_SHOW)) {
      const row = el("div", "pv-zip-row");
      const ext = extOf(f.name);
      row.appendChild(el("span", "pv-zip-ico", (ext || "?").slice(0, 3).toUpperCase()));
      const nameEl = el("span", "pv-zip-name", f.name);
      nameEl.title = f.name;
      row.appendChild(nameEl);
      const size = f._data && f._data.uncompressedSize;
      row.appendChild(el("span", "pv-zip-size", size != null ? fmtSize(size) : ""));
      const kind = previewKind(f.name, "");
      if (kind !== "none") {
        const pb = el("button", "pv-zip-btn", "预览");
        pb.type = "button";
        pb.addEventListener("click", async () => {
          try {
            const blob = await f.async("blob");
            if (blob.size > 30 * 1024 * 1024) { alert("该文件较大（" + fmtSize(blob.size) + "），请下载后查看"); return; }
            const url = URL.createObjectURL(blob);
            preview.hidden = false;
            $(".pv-zip-preview-name", preview).textContent = f.name + " · " + fmtSize(blob.size);
            const body = $(".pv-zip-preview-body", preview);
            body.innerHTML = "";
            const inner = el("div", "pv-root");
            body.appendChild(inner);
            await render(inner, { name: f.name, mime: "", kind: kind, size: blob.size, rawUrl: url, downloadUrl: url });
          } catch (e) { alert("读取压缩包内文件失败：" + e.message); }
        });
        row.appendChild(pb);
      }
      const db = el("button", "pv-zip-btn", "下载");
      db.type = "button";
      db.addEventListener("click", async () => {
        try { downloadBlob(await f.async("blob"), f.name.split("/").pop() || "file"); }
        catch (e) { alert("解压失败：" + e.message); }
      });
      row.appendChild(db);
      list.appendChild(row);
    }
    if (files.length === 0) list.appendChild(el("div", "pv-empty", "压缩包是空的"));
    if (files.length > MAX_SHOW) {
      const more = el("div", "pv-zip-row");
      more.appendChild(el("span", "pv-zip-name", `……还有 ${files.length - MAX_SHOW} 个文件未显示，请下载后查看`));
      list.appendChild(more);
    }
  }

  // ---------- PPTX ----------
  function parseXml(text) {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("XML 解析失败");
    return doc;
  }
  function byTag(node, name) { return node.getElementsByTagNameNS ? node.getElementsByTagNameNS("*", name) : []; }
  function firstTag(node, name) { const l = byTag(node, name); return l.length ? l[0] : null; }
  function resolvePath(base, target) {
    if (!target) return "";
    if (target.charAt(0) === "/") return target.slice(1);
    const parts = (base + "/" + target).split("/");
    const out = [];
    for (const p of parts) {
      if (!p || p === ".") continue;
      if (p === "..") out.pop(); else out.push(p);
    }
    return out.join("/");
  }
  function parseRels(xmlText) {
    const map = {};
    if (!xmlText) return map;
    try {
      const doc = parseXml(xmlText);
      for (const rel of byTag(doc, "Relationship")) {
        map[rel.getAttribute("Id")] = rel.getAttribute("Target");
      }
    } catch (e) {}
    return map;
  }
  function getRelId(node, localName) {
    return node.getAttribute("r:" + localName) ||
      node.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", localName) || "";
  }

  async function renderPptx(root, opts) {
    await loadScript("jszip.js");
    const buf = await fetchBuf(opts.rawUrl);
    const zip = await window.JSZip.loadAsync(buf);
    const presFile = zip.file("ppt/presentation.xml");
    if (!presFile) throw new Error("不是有效的 PPTX 文件");

    const presXml = parseXml(await presFile.async("string"));
    const sldSz = firstTag(presXml, "sldSz");
    const sldW = Number(sldSz && sldSz.getAttribute("cx")) || 12192000;
    const sldH = Number(sldSz && sldSz.getAttribute("cy")) || 6858000;

    // 幻灯片顺序：优先按 presentation.xml 的 sldIdLst + rels 解析
    let slidePaths = [];
    const sldIds = Array.from(byTag(presXml, "sldId"));
    if (sldIds.length) {
      const relsFile = zip.file("ppt/_rels/presentation.xml.rels");
      const rels = parseRels(relsFile ? await relsFile.async("string") : "");
      for (const s of sldIds) {
        const target = rels[getRelId(s, "id")];
        if (target) slidePaths.push(resolvePath("ppt", target));
      }
    }
    if (!slidePaths.length) {
      slidePaths = Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
        .sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
    }
    if (!slidePaths.length) throw new Error("没有找到幻灯片");
    const MAX_SLIDES = 80;
    const shownSlides = slidePaths.slice(0, MAX_SLIDES);

    root.innerHTML = "";
    const box = el("div", "pv-ppt");
    box.style.setProperty("--ratio", sldW + " / " + sldH);
    root.appendChild(box);

    const ptPerEmu = 1 / 12700;
    const slideWpt = sldW * ptPerEmu;

    for (let si = 0; si < shownSlides.length; si++) {
      const slidePath = shownSlides[si];
      const slideFile = zip.file(slidePath);
      if (!slideFile) continue;
      const slideXml = parseXml(await slideFile.async("string"));

      const wrap = el("div", "pv-slide-wrap");
      const no = el("div", "pv-slide-no", "第 " + (si + 1) + " / " + slidePaths.length + " 页");
      const slide = el("div", "pv-slide");
      wrap.appendChild(no); wrap.appendChild(slide);

      // 背景色
      const bg = firstTag(slideXml, "bg");
      if (bg) {
        const clr = firstTag(bg, "srgbClr");
        if (clr && clr.getAttribute("val")) slide.style.background = "#" + clr.getAttribute("val");
      }

      // 计算位置
      const posStyle = (node) => {
        const xfrm = firstTag(node, "xfrm");
        if (!xfrm) return null;
        const off = firstTag(xfrm, "off"), ext = firstTag(xfrm, "ext");
        if (!off || !ext) return null;
        const x = Number(off.getAttribute("x")) || 0, y = Number(off.getAttribute("y")) || 0;
        const cx = Number(ext.getAttribute("cx")) || 0, cy = Number(ext.getAttribute("cy")) || 0;
        return {
          left: (x / sldW * 100).toFixed(3) + "%",
          top: (y / sldH * 100).toFixed(3) + "%",
          width: (cx / sldW * 100).toFixed(3) + "%",
          height: (cy / sldH * 100).toFixed(3) + "%",
        };
      };
      const applyPos = (node, st) => {
        node.style.left = st.left; node.style.top = st.top; node.style.width = st.width; node.style.height = st.height;
      };

      // 文本框与形状文字
      for (const sp of Array.from(byTag(slideXml, "sp"))) {
        const body = firstTag(sp, "txBody");
        if (!body) continue;
        const paras = Array.from(byTag(body, "p"));
        const lines = [];
        let firstSize = 0, color = "", bold = false, align = "";
        for (const p of paras) {
          const texts = Array.from(byTag(p, "t")).map((t) => t.textContent || "").join("");
          lines.push(texts);
          const rPr = firstTag(p, "rPr") || firstTag(p, "endParaRPr");
          if (rPr && !firstSize) firstSize = Number(rPr.getAttribute("sz")) || 0;
          if (rPr) {
            const sf = firstTag(rPr, "srgbClr");
            if (sf && !color) color = sf.getAttribute("val") || "";
            if (rPr.getAttribute("b") === "1") bold = true;
          }
          const pPr = firstTag(p, "pPr");
          if (pPr && pPr.getAttribute("algn") && !align) align = pPr.getAttribute("algn");
        }
        const text = lines.join("\n").replace(/\n+$/, "");
        if (!text.trim()) continue;
        const st = posStyle(sp);
        if (!st) continue;
        const node = el("div", "pv-slide-item pv-slide-text");
        applyPos(node, st);
        const pt = firstSize ? firstSize / 100 : 18;
        node.style.fontSize = Math.max(0.6, Math.min(14, pt / slideWpt * 100)).toFixed(3) + "cqw";
        if (color) node.style.color = "#" + color;
        if (bold) node.style.fontWeight = "700";
        if (align === "ctr") node.style.textAlign = "center";
        else if (align === "r") node.style.textAlign = "right";
        node.textContent = text;
        slide.appendChild(node);
      }

      // 图片
      const slideDir = slidePath.slice(0, slidePath.lastIndexOf("/"));
      const slideBase = slidePath.slice(slidePath.lastIndexOf("/") + 1);
      const srelsFile = zip.file(slideDir + "/_rels/" + slideBase + ".rels");
      const srels = parseRels(srelsFile ? await srelsFile.async("string") : "");
      for (const pic of Array.from(byTag(slideXml, "pic"))) {
        const blip = firstTag(pic, "blip");
        if (!blip) continue;
        const rid = getRelId(blip, "embed");
        const target = srels[rid];
        if (!target) continue;
        const mediaPath = resolvePath(slideDir, target);
        const mediaFile = zip.file(mediaPath);
        if (!mediaFile) continue;
        const st = posStyle(pic);
        if (!st) continue;
        try {
          const blob = await mediaFile.async("blob");
          const url = URL.createObjectURL(blob);
          const img = el("img", "pv-slide-item pv-slide-img");
          img.src = url; img.alt = "";
          applyPos(img, st);
          slide.appendChild(img);
        } catch (e) { /* 单张图片失败不影响整页 */ }
      }

      // 表格
      for (const frame of Array.from(byTag(slideXml, "graphicFrame"))) {
        const tbl = firstTag(frame, "tbl");
        if (!tbl) continue;
        const st = posStyle(frame);
        if (!st) continue;
        const container = el("div", "pv-slide-item");
        applyPos(container, st);
        const table = el("table", "pv-slide-table");
        for (const trData of Array.from(byTag(tbl, "tr"))) {
          const tr = document.createElement("tr");
          for (const tc of Array.from(byTag(trData, "tc"))) {
            const td = document.createElement("td");
            td.textContent = Array.from(byTag(tc, "t")).map((t) => t.textContent || "").join("");
            tr.appendChild(td);
          }
          table.appendChild(tr);
        }
        container.appendChild(table);
        slide.appendChild(container);
      }

      box.appendChild(wrap);
    }

    if (slidePaths.length > MAX_SLIDES) {
      box.appendChild(el("div", "pv-tip", `演示文稿共 ${slidePaths.length} 页，仅显示前 ${MAX_SLIDES} 页，完整内容请下载查看`));
    }
  }

  // ---------- EPUB ----------
  async function renderEpub(root, opts) {
    await loadScript("epub.js");
    const buf = await fetchBuf(opts.rawUrl);
    const book = window.ePub(buf);
    root.innerHTML = "";
    const wrap = el("div", "pv-epub");
    const bar = el("div", "pv-epub-bar");
    const prev = el("button", "", "← 上一页"); prev.type = "button";
    const pos = el("span", "pv-epub-pos", "加载中…");
    const next = el("button", "", "下一页 →"); next.type = "button";
    bar.appendChild(prev); bar.appendChild(pos); bar.appendChild(next);
    const view = el("div", "pv-epub-view");
    wrap.appendChild(bar); wrap.appendChild(view);
    root.appendChild(wrap);

    let rendition;
    try {
      rendition = book.renderTo(view, { width: "100%", height: "100%", spread: "none" });
      await rendition.display();
    } catch (e) {
      showFallback(root, "EPUB 解析失败：" + (e && e.message ? e.message : "文件可能已损坏"), opts);
      return;
    }
    rendition.on("relocated", (location) => {
      try {
        const pct = location.start && typeof location.start.percentage === "number" ? Math.round(location.start.percentage * 100) : null;
        let label = "阅读中";
        if (location.start && location.start.displayed) {
          const d = location.start.displayed;
          label = `第 ${d.page} / ${d.total} 页`;
        }
        if (pct !== null) label += ` · ${pct}%`;
        pos.textContent = label;
      } catch (e) { pos.textContent = ""; }
    });
    prev.addEventListener("click", () => rendition.prev());
    next.addEventListener("click", () => rendition.next());
    root._cleanup = () => { try { book.destroy(); } catch (e) {} };
  }

  // ---------- 入口 ----------
  const RENDERERS = {
    image: renderImage,
    heic: renderHeic,
    tiff: renderTiff,
    video: renderVideo,
    audio: renderAudio,
    pdf: renderPdf,
    docx: renderDocx,
    sheet: renderSheet,
    csv: renderCsv,
    pptx: renderPptx,
    markdown: renderMarkdown,
    json: renderJson,
    text: renderCode,
    zip: renderZip,
    epub: renderEpub,
  };

  async function render(container, opts) {
    try { if (container._cleanup) { container._cleanup(); container._cleanup = null; } } catch (e) {}
    opts = opts || {};
    if (!opts.kind) opts.kind = previewKind(opts.name, opts.mime || "");
    container.classList.add("pv-root");
    container.innerHTML = '<div class="pv-loading"><span class="pv-spinner"></span><span>正在准备预览…</span></div>';
    const fn = RENDERERS[opts.kind];
    if (!fn) { showFallback(container, "该文件类型暂不支持在线预览，请下载后查看", opts); return; }
    try {
      await fn(container, opts);
    } catch (err) {
      console.error("[preview]", err);
      showFallback(container, (err && err.message) || "预览失败，请下载后查看", opts);
    }
  }

  window.OmniPreview = { render: render, previewKind: previewKind, extOf: extOf, fmtSize: fmtSize };
})();