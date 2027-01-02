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

  // 文件夹分享：多选下载（逐个下载所选文件，不打包）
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
      if (dlBtn && !dlBtn.dataset.running) {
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
        var urlOf = function (cb) {
          return "/f/" + encodeURIComponent(token) + "/file/" + encodeURIComponent(cb.value) + "/download";
        };
        if (picked.length === 1) { location.href = urlOf(picked[0]); return; }
        dlBtn.dataset.running = "1";
        dlBtn.disabled = true;
        dlBtn.textContent = "正在下载…";
        var i = 0;
        var next = function () {
          if (i >= picked.length) {
            delete dlBtn.dataset.running;
            update();
            return;
          }
          var iframe = document.createElement("iframe");
          iframe.style.display = "none";
          iframe.src = urlOf(picked[i++]);
          document.body.appendChild(iframe);
          setTimeout(function () { iframe.remove(); }, 60000);
          setTimeout(next, 400);
        };
        next();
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