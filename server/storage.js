// 本地文件存储：所有文件以随机 ID 落盘，不使用用户文件名做路径，天然免疫路径穿越
import fs from "node:fs";
import path from "node:path";
import { FILES_DIR, TMP_DIR } from "./config.js";
import { needsSandbox } from "./media.js";

export function storagePath(key) {
  if (!/^[a-z0-9]{1,4}\/[a-z0-9]{6,40}$/.test(String(key))) throw new Error("非法存储键");
  return path.join(FILES_DIR, key);
}

export function newStorageKey(fileId) {
  return `${fileId.slice(0, 2)}/${fileId}`;
}

export function removeStorage(key) {
  try {
    fs.rmSync(storagePath(key), { force: true });
  } catch (e) {
    console.error("[storage] 删除失败:", key, e.message);
  }
}

export function moveIntoStorage(tmpPath, key) {
  const dest = storagePath(key);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.renameSync(tmpPath, dest);
  return dest;
}

export function uploadTmpDir(uploadId) {
  if (!/^[a-z0-9]{6,40}$/.test(String(uploadId))) throw new Error("非法上传 ID");
  return path.join(TMP_DIR, uploadId);
}

function contentDisposition(type, filename) {
  const ascii = String(filename).replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/**
 * 流式发送文件，支持 Range（视频拖动进度条、断点下载）与 HEAD。
 * 调用方负责权限校验。
 */
export function streamFile(req, res, { filePath, size, mime, filename, inline = false, cacheControl = "private, no-store" }) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return res.status(404).json({ error: "文件不存在" });
  }
  size = Number(size ?? stat.size);
  const headers = {
    "Content-Type": mime || "application/octet-stream",
    "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", filename),
    "Accept-Ranges": "bytes",
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
  };
  if (needsSandbox(filename, mime)) {
    // 直接打开 HTML/SVG/JS 时放进沙箱，即使被当网页打开也不会执行脚本
    headers["Content-Security-Policy"] = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'";
  }

  if (size === 0) {
    res.writeHead(200, { ...headers, "Content-Length": "0" });
    return res.end();
  }

  const rangeHeader = req.headers.range;
  let start = 0;
  let end = size - 1;
  let partial = false;

  if (rangeHeader) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
    let valid = !!m && !(m[1] === "" && m[2] === "");
    if (valid) {
      if (m[1] === "") {
        const suffix = Number(m[2]);
        if (suffix > 0) {
          start = Math.max(0, size - suffix);
        } else valid = false;
      } else {
        start = Number(m[1]);
        end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) valid = false;
    }
    if (!valid) {
      res.writeHead(416, { ...headers, "Content-Range": `bytes */${size}` });
      return res.end();
    }
    partial = true;
  }

  headers["Content-Length"] = String(end - start + 1);
  if (partial) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;

  res.writeHead(partial ? 206 : 200, headers);
  if (req.method === "HEAD") return res.end();

  const stream = fs.createReadStream(filePath, { start, end });
  stream.on("error", (err) => {
    console.error("[stream] 读取失败:", err.message);
    res.destroy(err);
  });
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}