// 最近的服务器错误记录（内存环形缓冲，用于 /api/admin/diag 排查线上问题；重启后清空）
const ring = [];

export function recordError(err, req) {
  try {
    const e = err || {};
    const stackLines = String(e.stack || "").split("\n").slice(0, 8).join("\n");
    ring.unshift({
      time: new Date().toISOString(),
      method: req?.method || "",
      path: req?.originalUrl || req?.url || "",
      name: e.name || "",
      code: e.code || "",
      status: e.status || e.$metadata?.httpStatusCode || "",
      message: String(e.message || e).slice(0, 500),
      stack: stackLines.slice(0, 2000),
    });
    if (ring.length > 20) ring.length = 20;
  } catch {}
}

export function recentErrors() {
  return ring.slice(0, 10);
}