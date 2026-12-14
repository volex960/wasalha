/* وصلها — التحديث التلقائي: يسجّل الـservice worker وبيحدّث الصفحة لما تنزل نسخة جديدة */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var KEY = 'wasalha_build';
  var reg = null, reloading = false;

  // ما نعملش reload لو المستخدم بيكتب في فورم (دخول محل، طلب، عنوان) — بنعرض شريط تحديث بدل كده
  function busy() {
    try {
      var a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
      var f = document.querySelectorAll("input,textarea,select");
      for (var i = 0; i < f.length; i++) {
        if (f[i].type === "hidden" || f[i].type === "submit" || f[i].type === "button") continue;
        if (f[i].value && String(f[i].value).trim()) return true;
      }
    } catch (e) {}
    return false;
  }

  function banner() {
    if (document.getElementById("wasalhaNewVer")) return;
    var d = document.createElement("div");
    d.id = "wasalhaNewVer";
    d.setAttribute("style", "position:fixed;inset-inline:12px;bottom:14px;z-index:99999;background:#C2410C;color:#fff;" +
      "border-radius:14px;padding:11px 14px;font:700 13px/1.5 inherit;box-shadow:0 14px 30px -12px rgba(0,0,0,.45);" +
      "display:flex;align-items:center;gap:10px;justify-content:space-between;max-width:520px;margin:0 auto");
    d.innerHTML = "<span>فيه نسخة جديدة من التطبيق</span>" +
      '<button id="wasalhaNewVerBtn" style="background:#fff;color:#C2410C;border:0;border-radius:10px;padding:8px 14px;font:800 13px/1 inherit;cursor:pointer">تحديث</button>';
    document.body.appendChild(d);
    var b = document.getElementById("wasalhaNewVerBtn");
    if (b) b.addEventListener("click", function () { reloading = true; location.reload(); });
  }

  // مفيش تحديث تلقائي خالص — بنعرض شريط والمستخدم يضغط «تحديث».
  // (التحديث التلقائي كان بيمسح الفورم اللي بيتكتب فيه، زي تسجيل دخول المحل.)
  function reloadOnce() {
    if (reloading) return;
    banner();
  }

  function watch(registration) {
    reg = registration;
    registration.addEventListener('updatefound', function () {
      var sw = registration.installing;
      if (!sw) return;
      sw.addEventListener('statechange', function () {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) {
          try { sw.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
        }
      });
    });
  }

  navigator.serviceWorker.addEventListener('controllerchange', function () {
    // نسخة جديدة أخدت السيطرة → حدّث الصفحة مرة واحدة
    reloadOnce();
  });

  navigator.serviceWorker.register('firebase-messaging-sw.js', { scope: './' })
    .then(function (r) {
      watch(r);
      try { r.update(); } catch (e) {}
    })
    .catch(function () {});

  // فحص نسخة الموقع كل دقيقة (وعند رجوع المستخدم للصفحة)
  function checkBuild() {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d) return;
        var stamp = String(d.build || d.versionName || '') + '|' + String(d.versionCode || '');
        var prev = null;
        try { prev = localStorage.getItem(KEY); } catch (e) {}
        if (prev && prev !== stamp) {
          try { localStorage.setItem(KEY, stamp); } catch (e) {}
          if (reg) { try { reg.update(); } catch (e) {} }
          // لو فيه SW مسيطر، الـcontrollerchange هيعمل reload؛ وإلا نعملها هنا
          if (!navigator.serviceWorker.controller) reloadOnce();
          return;
        }
        try { localStorage.setItem(KEY, stamp); } catch (e) {}
      })
      .catch(function () {});
  }

  setInterval(checkBuild, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkBuild(); });
  setTimeout(checkBuild, 3000);
})();
