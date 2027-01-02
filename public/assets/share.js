// 公开分享页脚本：自动渲染预览 + 复制链接
(function () {
  "use strict";

  var cfgEl = document.getElementById("share-config");
  if (cfgEl && window.OmniPreview) {
    try {
      var cfg = JSON.parse(cfgEl.textContent || "{}");
      var target = document.getElementById("preview");
      if (target && cfg.kind && cfg.kind !== "none" && Number(cfg.size) <= 50 * 1024 * 1024) {
        window.OmniPreview.render(target, {
          kind: cfg.kind,
          name: cfg.name,
          mime: cfg.mime,
          size: cfg.size,
          rawUrl: cfg.rawUrl,
          downloadUrl: cfg.downloadUrl,
        });
      }
    } catch (e) {
      console.error("[share] 预览初始化失败", e);
    }
  }

  // 文件夹分享：多选下载（单个文件直下，多个文件 / 文件夹打包 ZIP）
  var listEl = document.querySelector(".fshare-list");
  if (listEl) {
    var token = listEl.getAttribute("data-token") || "";
    var allCb = document.getElementById("fshare-all");
    var selNum = document.getElementById("fshare-selnum");
    var dlBtn = document.getElementById("fshare-dlbtn");
    var cbs = Array.prototype.slice.call(listEl.querySelectorAll(".fshare-cb"));
    var update = function () {
      var picked = cbs.filter(function (cb) { return cb.checked; });
      if (allCb) {
        allCb.checked = picked.length > 0 && picked.length === cbs.length;
        allCb.indeterminate = picked.length > 0 && picked.length < cbs.length;
      }
      if (selNum) selNum.textContent = picked.length ? "已选 " + picked.length + " 项" : "可多选下载";
      if (dlBtn) {
        dlBtn.disabled = picked.length === 0;
        dlBtn.textContent = picked.length ? "下载所选（" + picked.length + "）" : "下载所选";
      }
    };
    cbs.forEach(function (cb) { cb.addEventListener("change", update); });
    if (allCb) {
      allCb.addEventListener("change", function () {
        cbs.forEach(function (cb) { cb.checked = allCb.checked; });
        update();
      });
    }
    if (dlBtn) {
      dlBtn.addEventListener("click", function () {
        var picked = cbs.filter(function (cb) { return cb.checked; });
        if (!picked.length) return;
        if (picked.length === 1 && picked[0].getAttribute("data-kind") === "file") {
          location.href = "/f/" + encodeURIComponent(token) + "/file/" + encodeURIComponent(picked[0].value) + "/download";
          return;
        }
        var ids = picked.map(function (cb) {
          return (cb.getAttribute("data-kind") === "folder" ? "d:" : "f:") + cb.value;
        }).join(",");
        location.href = "/f/" + encodeURIComponent(token) + "/download?ids=" + encodeURIComponent(ids);
      });
    }
    update();
  }

  var copyBtn = document.getElementById("copy-link-btn");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var url = location.href;
      var original = copyBtn.innerHTML;
      var timer = null;
      var done = function () {
        copyBtn.textContent = "已复制 ✓";
        if (timer) clearTimeout(timer);
        timer = setTimeout(function () { copyBtn.innerHTML = original; }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(fallback);
      } else {
        fallback();
      }
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = url;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); done(); } catch (e) {}
        ta.remove();
      }
    });
  }
})();