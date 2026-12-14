/* وصلها — التحديث التلقائي: يسجّل الـservice worker وبيحدّث الصفحة لما تنزل نسخة جديدة */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var KEY = 'wasalha_build';
  var reg = null, reloading = false;

  function reloadOnce() {
    if (reloading) return;
    reloading = true;
    location.reload();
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
