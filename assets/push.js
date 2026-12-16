/* =====================================================================
   وصلها — إشعارات Web Push من غير FCM
   • WPush.register()  بعد تسجيل دخول صاحب المحل: بيطلب إذن الإشعارات،
     بيسجل service worker، بيعمل اشتراك push، وبيبعت الاشتراك + توكن
     الدخول للـWorker اللي بيتحقق منه ويخزنه.
   • WPush.order()  بعد ما الطلب يتسجل: بيبلغ الـWorker يبعت تنبيه لصاحب
     المحل بس (رقم الطلب + الإجمالي، من غير أي بيانات عميل).
   ===================================================================== */
(function (w) {
  "use strict";

  var CFG = w.WASALHA_CONFIG || {};
  function worker() {
    var u = ((CFG.push || {}).worker) || "";
    return u.replace(/\/$/, "");
  }
  function b64uToBytes(s) {
    var b = s.replace(/-/g, "+").replace(/_/g, "/");
    var bin = atob(b + "===".slice((b.length + 3) % 4));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function state() {
    try { return JSON.parse(localStorage.getItem("wasalha_push") || "null") || {}; } catch (e) { return {}; }
  }
  function setState(s) {
    try { localStorage.setItem("wasalha_push", JSON.stringify(s)); } catch (e) {}
  }
  function supported() {
    return typeof navigator !== "undefined" && "serviceWorker" in navigator &&
      typeof PushManager !== "undefined" && typeof Notification !== "undefined";
  }

  function getToken() {
    return new Promise(function (res) {
      try {
        var A = w.WASALHA;
        if (!A || !A.auth) return res("");
        var a = A.auth();
        var u = a && a.currentUser;
        if (!u || !u.getIdToken) return res("");
        u.getIdToken().then(function (t) { res(t || ""); }, function () { res(""); });
      } catch (e) { res(""); }
    });
  }

  /* تسجيل الجهاز — لازم يترجع منه وعد بنتيجة مفهومة للمستخدم */
  function register() {
    var W = worker();
    if (!W) return Promise.resolve({ ok: false, reason: "no-worker" });
    if (!supported()) return Promise.resolve({ ok: false, reason: "unsupported" });
    if (Notification.permission === "denied") return Promise.resolve({ ok: false, reason: "denied" });

    return Notification.requestPermission().then(function (perm) {
      if (perm !== "granted") return { ok: false, reason: perm };
      return navigator.serviceWorker.register("push-sw.js", { scope: "./" }).then(function (reg) {
        return fetch(W + "/vapid").then(function (r) { return r.json(); }).then(function (j) {
          var key = j && j.key;
          if (!key) throw new Error("no-vapid");
          return reg.pushManager.getSubscription().then(function (existing) {
            if (existing) return existing;
            return reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: b64uToBytes(key)
            });
          });
        });
      }).then(function (sub) {
        return getToken().then(function (token) {
          if (!token) return { ok: false, reason: "no-token" };
          return fetch(W + "/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken: token, subscription: sub.toJSON() })
          }).then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (j) {
            var ok = !!(j && j.ok);
            setState({ ok: ok, store: j && j.store, at: new Date().toISOString() });
            return { ok: ok, store: j && j.store, reason: ok ? "" : (j && j.error) || "server" };
          });
        });
      });
    }).catch(function (e) {
      return { ok: false, reason: (e && (e.name || e.message)) || "error" };
    });
  }

  /* تبليغ الـWorker بطلب جديد — مش بنستنى الرد، الطلب نفسه متسجل بالفعل */
  function order(o) {
    var W = worker();
    if (!W || !o || !o.orderId || !o.storeId) return;
    try {
      fetch(W + "/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: String(o.orderId),
          storeId: String(o.storeId),
          total: Number(o.total) || 0,
          storeName: String(o.storeName || "").slice(0, 40)
        })
      }).catch(function () {});
    } catch (e) {}
  }

  w.WPush = { register: register, order: order, state: state, supported: supported };
})(window);
