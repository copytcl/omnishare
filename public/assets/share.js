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