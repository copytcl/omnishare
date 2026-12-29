// 文件类型判定：在线预览方式、列表图标分类、MIME 纠正
// 预览方式（previewKind）与图标分类（kindOf）是两套概念：
//   previewKind 决定用哪种渲染器；kindOf 决定列表筛选与图标配色。

const EXT_PREVIEW = {};
function reg(kind, exts) {
  for (const e of exts) EXT_PREVIEW[e] = kind;
}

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
reg("text", [
  "txt", "log", "xml", "yml", "yaml", "ini", "cfg", "conf", "toml", "env",
  "sh", "bash", "zsh", "bat", "cmd", "ps1", "js", "mjs", "cjs", "ts", "tsx", "jsx",
  "css", "scss", "less", "html", "htm", "py", "go", "rs", "java", "c", "h", "cpp",
  "hpp", "cs", "php", "rb", "sql", "vue", "svelte", "srt", "vtt", "ass", "dockerfile",
  "gitignore", "properties", "gradle", "kt", "swift", "lua", "pl", "r", "scala",
  "dart", "ex", "exs", "erl", "clj", "hs", "tex", "proto", "graphql", "gql", "diff", "patch",
]);

export function extOf(name) {
  const base = String(name ?? "").split(/[\\/]/).pop() ?? "";
  const i = base.lastIndexOf(".");
  return (i > 0 ? base.slice(i + 1) : base).toLowerCase();
}

/** 返回预览方式；不能预览返回 "none" */
export function previewKind(name, mime = "") {
  const ext = extOf(name);
  if (EXT_PREVIEW[ext]) return EXT_PREVIEW[ext];
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("text/")) return "text";
  return "none";
}

const KIND_CATS = {
  image: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico", "avif", "jfif", "apng", "heic", "heif", "tif", "tiff"],
  video: ["mp4", "mov", "mkv", "webm", "avi", "m4v", "3gp", "ogv", "flv", "ts", "mts", "m2ts"],
  audio: ["mp3", "wav", "flac", "ogg", "m4a", "aac", "opus", "weba", "mka", "oga", "wma", "aiff"],
  doc: ["pdf", "doc", "docx", "xls", "xlsx", "xlsm", "ods", "csv", "tsv", "ppt", "pptx", "md", "markdown", "mdx", "epub", "rtf", "pages", "numbers", "key"],
  archive: ["zip", "rar", "7z", "tar", "gz", "bz2", "xz", "tgz", "iso", "cab"],
  code: ["json", "jsonc", "xml", "yml", "yaml", "txt", "log", "ini", "cfg", "conf", "toml", "env", "sh", "bash", "bat", "cmd", "ps1", "js", "mjs", "cjs", "ts", "tsx", "jsx", "css", "scss", "html", "htm", "py", "go", "rs", "java", "c", "cpp", "h", "hpp", "cs", "php", "rb", "sql", "vue", "svelte", "kt", "swift", "lua", "dart", "proto", "srt", "vtt"],
};
const EXT_CAT = {};
for (const [cat, exts] of Object.entries(KIND_CATS)) for (const e of exts) EXT_CAT[e] = cat;

/** 列表筛选与图标使用的大类：image | video | audio | doc | archive | code | other */
export function kindOf(name, mime = "") {
  const ext = extOf(name);
  if (EXT_CAT[ext]) return EXT_CAT[ext];
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("text/")) return "code";
  return "other";
}

// 很多浏览器上传时给的是 application/octet-stream，按扩展名修正后才能在线播放/预览
const MIME_MAP = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  svg: "image/svg+xml", bmp: "image/bmp", ico: "image/x-icon", avif: "image/avif", apng: "image/apng",
  heic: "image/heic", heif: "image/heif", tif: "image/tiff", tiff: "image/tiff",
  mp4: "video/mp4", mov: "video/quicktime", mkv: "video/x-matroska", webm: "video/webm",
  avi: "video/x-msvideo", m4v: "video/mp4", "3gp": "video/3gpp", ogv: "video/ogg",
  mp3: "audio/mpeg", wav: "audio/wav", flac: "audio/flac", ogg: "audio/ogg", m4a: "audio/mp4",
  aac: "audio/aac", opus: "audio/opus", weba: "audio/webm", mka: "audio/x-matroska", oga: "audio/ogg",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xlsm: "application/vnd.ms-excel.sheet.macroEnabled.12",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel", doc: "application/msword", ppt: "application/vnd.ms-powerpoint",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  zip: "application/zip", epub: "application/epub+zip",
  txt: "text/plain; charset=utf-8", md: "text/markdown; charset=utf-8",
  json: "application/json; charset=utf-8", csv: "text/csv; charset=utf-8",
  html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", xml: "application/xml; charset=utf-8",
  js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", yml: "text/yaml; charset=utf-8",
  yaml: "text/yaml; charset=utf-8", log: "text/plain; charset=utf-8",
};

export function mimeFor(name, supplied = "") {
  const byExt = MIME_MAP[extOf(name)];
  const s = String(supplied || "").split(";")[0].trim().toLowerCase();
  if (byExt && (!s || s === "application/octet-stream" || s === "binary/octet-stream")) return byExt;
  if (!s && byExt) return byExt;
  if (!s) return "application/octet-stream";
  // 文本类补充 utf-8，避免中文乱码
  if (s.startsWith("text/") && !String(supplied).includes("charset")) return `${supplied}; charset=utf-8`;
  return supplied;
}

/** HTML/SVG/XML 这类直接打开可能执行脚本的类型，内联响应要加 CSP sandbox */
export function needsSandbox(name, mime = "") {
  const ext = extOf(name);
  return ["html", "htm", "svg", "xml", "xhtml", "xhtml"].includes(ext) || String(mime).includes("text/html") || String(mime).includes("javascript");
}

export const KIND_LABELS = {
  image: "图片", video: "视频", audio: "音频", doc: "文档", archive: "压缩包", code: "代码 / 文本", other: "其他",
};