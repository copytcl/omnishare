/* OmniShare Service Worker —— 只处理后台上传（Background Fetch）事件，不拦截页面请求。
 * 页面把待上传的分块交给浏览器（registration.backgroundFetch.fetch），
 * 由浏览器在后台传输：切到其他应用、锁屏时也会继续，全部传完后由这里调用合并接口并通知页面。
 * 版本：__V__（随应用版本更新，触发浏览器更新 SW） */

self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()); });

async function notifyClients(message) {
  try {
    const list = await self.clients.matchAll({ includeUncontrolled: true, type: "window" });
    for (const c of list) { try { c.postMessage(message); } catch (e) {} }
  } catch (e) {}
}

function uploadIdOf(reg) {
  // 任务 id 形如 omni-<uploadId>-<随机后缀>
  return String((reg && reg.id) || "").split("-")[1] || "";
}

// 所有分块都上传成功：调用服务端合并接口
self.addEventListener("backgroundfetchsuccess", (event) => {
  event.waitUntil((async () => {
    const reg = event.registration;
    const uploadId = uploadIdOf(reg);
    let ok = false, file = null, error = "";
    try {
      const res = await fetch("/api/uploads/" + encodeURIComponent(uploadId) + "/complete", {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && data.file) { ok = true; file = data.file; }
      else error = (data && data.error) || ("合并失败（HTTP " + res.status + "）");
    } catch (e) { error = "网络错误，合并失败"; }
    try { await event.updateUI({ title: ok ? "上传完成：" + ((file && file.name) || "") : "上传失败：" + (error || "") }); } catch (e) {}
    await notifyClients({ type: "bg-upload-complete", uploadId, jobId: String((reg && reg.id) || ""), ok, file, error });
  })());
});

// 有分块上传失败（可能网络中断或服务端报错）
self.addEventListener("backgroundfetchfail", (event) => {
  event.waitUntil((async () => {
    const reg = event.registration;
    try { await event.updateUI({ title: "后台上传中断" }); } catch (e) {}
    await notifyClients({ type: "bg-upload-fail", uploadId: uploadIdOf(reg), jobId: String((reg && reg.id) || ""), reason: (reg && reg.failureReason) || "fetch-error" });
  })());
});

// 被暂停 / 取消
self.addEventListener("backgroundfetchabort", (event) => {
  event.waitUntil((async () => {
    await notifyClients({ type: "bg-upload-abort", uploadId: uploadIdOf(event.registration), jobId: String((event.registration && event.registration.id) || "") });
  })());
});