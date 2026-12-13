/* =====================================================================
   وصلها — طبقة التتبع (Firestore مباشرة)
   wasalha/track/list/{orderId}     صفحة تتبع العميل (بدون بيانات شخصية)
   wasalha/tasks/list/{orderId_xx}  شاشة المندوب (الرابط نفسه هو المفتاح)
   ===================================================================== */
(function (w) {
  "use strict";
  var FB = {
    apiKey: "AIzaSyDIVZ14AOaeOTT2jDZb6IVBKANl73OayPw",
    authDomain: "kzmed-directory.firebaseapp.com",
    projectId: "kzmed-directory",
    storageBucket: "kzmed-directory.firebasestorage.app",
    messagingSenderId: "834132001116",
    appId: "1:834132001116:web:79e373d55156496a294199"
  };
  var db = null, promise = null;

  function load(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
  }
  function init() {
    if (promise) return promise;
    promise = load("https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js")
      .then(function () { return load("https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore-compat.js"); })
      .then(function () {
        if (!w.firebase.apps.length) w.firebase.initializeApp(FB);
        db = w.firebase.firestore(); return true;
      })
      .catch(function () { return false; });
    return promise;
  }
  function ref(kind, id) { return db.collection("wasalha").doc(kind).collection("list").doc(id); }
  function get(kind, id) {
    return init().then(function (ok) {
      if (!ok) return null;
      return ref(kind, id).get().then(function (s) { return s.exists ? s.data() : null; }).catch(function () { return null; });
    });
  }
  function watch(kind, id, cb) {
    init().then(function (ok) {
      if (!ok) { cb(null); return; }
      ref(kind, id).onSnapshot(
        function (s) { cb(s.exists ? s.data() : null); },
        function () { cb(null); }
      );
    });
  }
  function save(kind, id, patch) {
    return init().then(function (ok) {
      if (!ok) return false;
      return ref(kind, id).set(patch, { merge: true }).then(function () { return true; }).catch(function () { return false; });
    });
  }
  function token() { return Math.random().toString(36).slice(2, 8).toUpperCase(); }

  w.WASALHA_TRACK = {
    init: init, get: get, watch: watch, save: save, token: token,
    track: function (id) { return get("track", id); },
    saveTrack: function (id, p) { return save("track", id, p); },
    task: function (id) { return get("tasks", id); },
    saveTask: function (id, p) { return save("tasks", id, p); },
    watchTask: function (id, cb) { watch("tasks", id, cb); },
    watchTrack: function (id, cb) { watch("track", id, cb); }
  };
})(window);
