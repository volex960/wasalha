/* =====================================================================
   وصلها — طبقة الإشعارات
   • سجل إشعارات داخل الموقع (Firestore: wasalha/notifications/list)
   • تنبيهات المتصفح/الموبايل (Service Worker + FCM token)
   الاستخدام من أي صفحة:
     WNotify.init({ role:'merchant'|'admin'|'customer', uid:'...' })
     WNotify.log({ audience:'admin'|'merchant:UID'|'user:UID', title, body, kind, orderId })
   ===================================================================== */
(function (w) {
  "use strict";

  var CFG = w.WASALHA_CONFIG || {};
  var FB = (w.WASALHA && w.WASALHA.FB) || null;
  var S = {
    role: "", uid: "", key: "", list: [], loaded: false,
    panel: null, btn: null, badge: null, status: null,
    perm: (typeof Notification !== "undefined") ? Notification.permission : "denied",
    swReg: null, fcm: "", fcmState: "", db: null
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function ago(iso) {
    var t = new Date(iso).getTime();
    if (!t || isNaN(t)) return "";
    var d = Math.floor((Date.now() - t) / 1000);
    if (d < 60) return "دلوقتي";
    if (d < 3600) return "من " + Math.floor(d / 60) + " دقيقة";
    if (d < 86400) return "من " + Math.floor(d / 3600) + " ساعة";
    return "من " + Math.floor(d / 86400) + " يوم";
  }
  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem(key) || "null");
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
    return null;
  }
  function readIds() { return store("wn_read_" + S.key) || []; }
  function markRead(ids) {
    var cur = readIds();
    ids.forEach(function (id) { if (cur.indexOf(id) < 0) cur.push(id); });
    store("wn_read_" + S.key, cur.slice(-300));
    render();
  }

  /* ---------- واجهة ---------- */
  function css() {
    if (document.getElementById("wn-style")) return;
    var st = document.createElement("style");
    st.id = "wn-style";
    st.textContent = [
      ".wn-btn{position:relative;border:1px solid #E4D9C8;background:#fff;border-radius:10px;padding:8px 11px;font:700 12.5px/1 inherit;cursor:pointer;color:#3B3630;font-family:inherit}",
      ".wn-btn:hover{background:#FDF3E7}",
      ".wn-badge{position:absolute;top:-7px;inset-inline-start:-7px;background:#C2410C;color:#fff;border-radius:999px;font:700 11px/1 inherit;padding:3px 6px;min-width:18px;text-align:center}",
      ".wn-float{position:fixed;top:12px;inset-inline-start:12px;z-index:9998}",
      ".wn-panel{position:fixed;inset-inline-start:12px;bottom:12px;width:min(370px,93vw);max-height:72vh;overflow:auto;background:#fff;border:1px solid #E4D9C8;border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.18);z-index:9999;display:none;padding:12px;font-family:inherit;text-align:start}",
      ".wn-panel.on{display:block}",
      ".wn-panel h4{margin:0 0 8px;font-size:15px;color:#3B3630;display:flex;justify-content:space-between;align-items:center;gap:8px}",
      ".wn-panel h4 button{border:0;background:none;font:700 12px/1 inherit;color:#8A8073;cursor:pointer;font-family:inherit}",
      ".wn-item{border:1px solid #EFE6D8;border-radius:10px;padding:9px 10px;margin-bottom:8px;background:#FFFDF9}",
      ".wn-item.unread{background:#FFF4E6;border-color:#F5C08B}",
      ".wn-item b{display:block;font-size:13.5px;color:#3B3630}",
      ".wn-item span{display:block;font-size:12.5px;color:#6B6459;margin-top:3px;line-height:1.5}",
      ".wn-item small{display:block;font-size:11px;color:#9C9488;margin-top:5px}",
      ".wn-empty{font-size:12.5px;color:#8A8073;text-align:center;padding:14px 4px}",
      ".wn-push{width:100%;margin-top:4px;border:1px dashed #E4D9C8;background:#FFFDF9;border-radius:10px;padding:9px;font:700 12.5px/1.4 inherit;color:#3B3630;cursor:pointer;font-family:inherit}",
      ".wn-push.on{border-style:solid;border-color:#15803D;color:#15803D;background:#F1FBF4}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function buildUI() {
    css();
    var host = document.querySelector(".tb__in");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wn-btn";
    btn.setAttribute("aria-label", "الإشعارات");
    btn.innerHTML = "🔔<span class=\"wn-badge\" style=\"display:none\">0</span>";
    if (host) host.appendChild(btn);
    else {
      var wrap = document.createElement("div");
      wrap.className = "wn-float";
      wrap.appendChild(btn);
      document.body.appendChild(wrap);
    }
    var panel = document.createElement("div");
    panel.className = "wn-panel";
    panel.innerHTML = "<h4><span>الإشعارات</span><button type=\"button\" data-wn-close>إغلاق ✕</button></h4>" +
      "<div data-wn-list></div>" +
      "<button type=\"button\" class=\"wn-push\" data-wn-push>تشغيل إشعارات الموبايل</button>" +
      "<div style=\"font-size:11px;color:#9C9488;margin-top:6px\" data-wn-status></div>";
    document.body.appendChild(panel);
    S.btn = btn; S.panel = panel;
    S.badge = btn.querySelector(".wn-badge");
    S.status = panel.querySelector("[data-wn-status]");

    btn.addEventListener("click", function () {
      var open = panel.classList.toggle("on");
      if (open) {
        render();
        markRead(S.list.map(function (n) { return n.id; }));
      }
    });
    panel.querySelector("[data-wn-close]").addEventListener("click", function () { panel.classList.remove("on"); });
    panel.querySelector("[data-wn-push]").addEventListener("click", function () { enablePush(); });
  }

  function render() {
    if (!S.panel) return;
    var read = readIds();
    var unread = S.list.filter(function (n) { return read.indexOf(n.id) < 0; }).length;
    S.badge.textContent = unread > 9 ? "9+" : String(unread);
    S.badge.style.display = unread ? "block" : "none";
    var list = S.panel.querySelector("[data-wn-list]");
    if (!S.list.length) { list.innerHTML = "<div class=\"wn-empty\">مفيش إشعارات لسه</div>"; return; }
    list.innerHTML = S.list.map(function (n) {
      var isNew = read.indexOf(n.id) < 0;
      return "<div class=\"wn-item" + (isNew ? " unread" : "") + "\">" +
        "<b>" + esc(n.title || "إشعار") + "</b>" +
        "<span>" + esc(n.body || "") + "</span>" +
        "<small>" + esc(ago(n.createdAt)) + "</small></div>";
    }).join("");
  }

  /* ---------- تنبيه المتصفح ---------- */
  function showLocal(n) {
    if (S.perm !== "granted") return;
    var opts = {
      body: n.body || "", icon: "assets/brand/app-icon-192.png",
      badge: "assets/brand/app-icon-96.png", tag: n.orderId || n.id || "wasalha",
      dir: "rtl", lang: "ar", data: { url: "./" }
    };
    try {
      if (S.swReg && S.swReg.showNotification) { S.swReg.showNotification(n.title || "وصلها", opts); return; }
      if (typeof Notification !== "undefined") { new Notification(n.title || "وصلها", opts); }
    } catch (e) {}
  }

  /* ---------- قراءة السجل ---------- */
  function listen() {
    try { S.db = w.firebase.firestore(); } catch (e) { return; }
    S.db.collection("wasalha").doc("notifications").collection(S.key).limit(50)
      .onSnapshot(function (snap) {
        var first = !S.loaded;
        S.loaded = true;
        snap.docChanges().forEach(function (ch) {
          if (ch.type === "added" && !first) showLocal(Object.assign({ id: ch.doc.id }, ch.doc.data()));
        });
        var a = [];
        snap.forEach(function (d) { a.push(Object.assign({ id: d.id }, d.data())); });
        a.sort(function (x, y) { return String(y.createdAt || "").localeCompare(String(x.createdAt || "")); });
        S.list = a; render();
      }, function () { /* مش مسموح — بنكمل بدون سجل */ });
  }

  /* ---------- تسجيل التوكن (FCM) ---------- */
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
  }
  function setStatus(t) { if (S.status) S.status.textContent = t; }

  function enablePush() {
    if (typeof Notification === "undefined") { setStatus("المتصفح ده مش بيدعم الإشعارات"); return; }
    var pushBtn = S.panel.querySelector("[data-wn-push]");
    pushBtn.disabled = true; setStatus("بنجهز الإشعارات…");
    Notification.requestPermission().then(function (p) {
      S.perm = p;
      if (p !== "granted") {
        pushBtn.disabled = false;
        setStatus(p === "denied" ? "الإشعارات مرفوضة من إعدادات المتصفح — فعّلها من إعدادات الموقع" : "محتاج توافق على الإشعارات");
        return;
      }
      return navigator.serviceWorker.register("firebase-messaging-sw.js").then(function (reg) {
        S.swReg = reg;
        setStatus("الإشعارات اتفعّلت على الجهاز ده ✅");
        pushBtn.classList.add("on");
        pushBtn.textContent = "إشعارات الموبايل شغالة";
        pushBtn.disabled = false;
        var vapid = ((CFG.push || {}).vapidKey) || "";
        if (!vapid) { setStatus("الإشعارات اتفعّلت على الجهاز ده (من غير مفتاح دفع)"); return; }
        return loadScript("https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js")
          .then(function () {
            var msg = w.firebase.messaging();
            msg.onMessage(function (pl) {
              var n = (pl && pl.notification) || {};
              var d = (pl && pl.data) || {};
              showLocal({ title: n.title || d.title, body: n.body || d.body, id: "fcm" + Date.now() });
            });
            return msg.getToken({ vapidKey: vapid });
          })
          .then(function (token) {
            if (!token) return;
            S.fcm = token; S.fcmState = "ok";
            setStatus("الإشعارات اتفعّلت على الجهاز ده ✅");
            var id = token.replace(/\//g, "_");
            return S.db.collection("wasalha").doc("pushTokens").collection("list").doc(id).set({
              token: token, role: S.role, key: S.key, uid: S.uid || "",
              ua: navigator.userAgent.slice(0, 180), createdAt: new Date().toISOString()
            }, { merge: true });
          })
          .catch(function (e) {
            S.fcmState = "fail:" + ((e && (e.code || e.message)) || "");
            setStatus("الإشعارات شغالة على الجهاز، بس التسجيل في خدمة الدفع محتاج مراجعة");
          });
      });
    }).catch(function () { pushBtn.disabled = false; setStatus("مش قادر أفعّل الإشعارات"); });
  }

  /* ---------- كتابة إشعار (من أي صفحة) ---------- */
  function log(n) {
    var doc = {
      audience: n.audience, title: n.title || "إشعار", body: n.body || "",
      kind: n.kind || "info", orderId: n.orderId || "", orderNo: n.orderNo || "",
      storeName: n.storeName || "", createdAt: new Date().toISOString()
    };
    sendPush(doc);
    if (S.db) {
      return S.db.collection("wasalha").doc("notifications").collection(doc.audience).add(doc)
        .then(function () { return true; }).catch(function () { return restLog(doc); });
    }
    return restLog(doc);
  }
  // إشعار في الخلفية (الموبايل مقفول) عبر Cloudflare Worker → FCM
  function sendPush(doc) {
    var w = ((CFG.push || {}).worker) || "";
    if (!w) return;
    try {
      fetch(w.replace(/\/$/, "") + "/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audience: doc.audience, title: doc.title, body: doc.body, orderId: doc.orderId })
      }).catch(function () {});
    } catch (e) {}
  }

  function restLog(doc) {
    if (!FB) return Promise.resolve(false);
    var f = {};
    Object.keys(doc).forEach(function (k) { f[k] = { stringValue: String(doc[k] == null ? "" : doc[k]) }; });
    var url = "https://firestore.googleapis.com/v1/projects/" + FB.projectId +
      "/databases/(default)/documents/wasalha/notifications/" + encodeURIComponent(doc.audience) + "?key=" + FB.apiKey;
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields: f }) })
      .then(function (r) { return r.ok; }).catch(function () { return false; });
  }

  /* ---------- التشغيل ---------- */
  function init(opts) {
    opts = opts || {};
    S.role = opts.role || "customer";
    S.uid = opts.uid || "";
    S.key = S.role === "admin" ? "admin" : (S.role === "merchant" ? "m_" + S.uid : "u_" + S.uid);
    buildUI();
    if (S.perm === "granted" && navigator.serviceWorker) {
      navigator.serviceWorker.register("firebase-messaging-sw.js").then(function (r) { S.swReg = r; }).catch(function () {});
    }
    listen();
    return S.key;
  }

  w.WNotify = { init: init, log: log, state: S, render: render };
})(window);
