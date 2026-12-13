/* =====================================================================
   وصلها — طبقة التخزين والحسابات
   ملف واحد بيتحكم في كل حاجة: حسابات المحلات (Firebase Auth على مشروع
   الدليل kzmed-directory) + تخزين الطلبات والمخزون والكشوف.
   عشان تنقل التخزين لقاعدة بيانات حقيقية: عدّل الدالة DB تحت وبس.
   ===================================================================== */
(function (w) {
  "use strict";
  var CFG = w.WASALHA_CONFIG || {};

  /* ---------- Firebase (Auth only — دومين volex960.github.io معتمد) ---------- */
  var FB = {
    apiKey: "AIzaSyDIVZ14AOaeOTT2jDZb6IVBKANl73OayPw",
    authDomain: "kzmed-directory.firebaseapp.com",
    projectId: "kzmed-directory",
    storageBucket: "kzmed-directory.firebasestorage.app",
    messagingSenderId: "834132001116",
    appId: "1:834132001116:web:79e373d55156496a294199"
  };
  var auth = null, fbReady = false;

  function loadFirebase(cb) {
    if (fbReady) return cb(true);
    var s1 = document.createElement("script");
    s1.src = "https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js";
    s1.onload = function () {
      var s2 = document.createElement("script");
      s2.src = "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth-compat.js";
      s2.onload = function () {
        try { w.firebase.initializeApp(FB); auth = w.firebase.auth(); fbReady = true; cb(true); }
        catch (e) { cb(false); }
      };
      s2.onerror = function () { cb(false); };
      document.head.appendChild(s2);
    };
    s1.onerror = function () { cb(false); };
    document.head.appendChild(s1);
  }

  /* ---------- تخزين محلي مشترك (قابل للتبديل بـ Firestore) ---------- */
  var NS = "wasalha.v1.";
  function key(k) { return NS + k; }
  function read(k, d) {
    try { var r = localStorage.getItem(key(k)); return r ? JSON.parse(r) : d; } catch (e) { return d; }
  }
  function write(k, v) {
    try { localStorage.setItem(key(k), JSON.stringify(v)); return true; } catch (e) { return false; }
  }
  function uid(p) { return (p || "id") + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  var DB = {
    /* محلات */
    stores: function () { return read("stores", {}); },
    store: function (id) { return DB.stores()[id] || null; },
    saveStore: function (s) { var a = DB.stores(); a[s.id] = s; return write("stores", a); },
    /* طلبات */
    orders: function () { return read("orders", []); },
    addOrder: function (o) { var a = DB.orders(); a.unshift(o); write("orders", a); notify(o); return o; },
    setOrderStatus: function (id, st) {
      var a = DB.orders();
      for (var i = 0; i < a.length; i++) if (a[i].id === id) { a[i].status = st; a[i].statusAt = new Date().toISOString(); }
      write("orders", a); return a;
    },
    ordersOf: function (storeId) { return DB.orders().filter(function (o) { return o.storeId === storeId; }); },
    /* مخزون: { storeId: { itemId: {qty, available} } } */
    stock: function () { return read("stock", {}); },
    stockOf: function (storeId) { return DB.stock()[storeId] || {}; },
    setStock: function (storeId, itemId, patch) {
      var s = DB.stock(); s[storeId] = s[storeId] || {}; s[storeId][itemId] = s[storeId][itemId] || {};
      Object.assign(s[storeId][itemId], patch); write("stock", s); return s[storeId][itemId];
    },
    /* كشوف العمولة */
    statements: function () { return read("statements", {}); },
    markCollected: function (storeId, month, by) {
      var s = DB.statements(); s[storeId + "|" + month] = { collected: true, at: new Date().toISOString(), by: by || "admin" };
      write("statements", s);
    }
  };

  /* ---------- بث الطلب لحظيًا (ntfy) + استقبال في لوحة المحل ---------- */
  function notify(order) {
    var ch = (CFG.channels || {});
    if (!ch.base || !ch.orders) return;
    try {
      fetch(ch.base + "/" + ch.orders, {
        method: "POST",
        headers: { "Title": "order", "Tags": "bell" },
        body: JSON.stringify(order)
      });
    } catch (e) {}
  }

  /* ---------- أدوات ---------- */
  var STATUS = {
    new: { t: "جديد", c: "#C2410C" },
    preparing: { t: "بيتجهز", c: "#B45309" },
    onway: { t: "في الطريق", c: "#0369A1" },
    delivered: { t: "اتسلّم", c: "#15803D" },
    canceled: { t: "ملغي", c: "#B91C1C" }
  };

  function money(n) {
    var cur = (CFG.currency || {}).symbol || "ج.م";
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString("ar-EG") + " " + cur;
  }

  /* ---------- كشف فترة ---------- */
  function periodSummary(orders, days) {
    var since = Date.now() - (days || 30) * 864e5;
    var list = orders.filter(function (o) {
      return new Date(o.createdAt).getTime() >= since && o.status !== "canceled";
    });
    var total = list.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0);
    var pct = Number(CFG.commission_percent || 5);
    return {
      count: list.length,
      total: total,
      commission: Math.round(total * pct) / 100,
      orders: list
    };
  }

  // ربط حساب المحل بمحل موجود في الكتالوج (بالاسم) عشان يستقبل طلباته
  function matchCatalog(name) {
    var all = w.WASALHA_STORES || [];
    var n = String(name || "").trim();
    for (var i = 0; i < all.length; i++) {
      if (all[i].name.trim() === n) return all[i].id;
    }
    for (var j = 0; j < all.length; j++) {
      if (n && (all[j].name.indexOf(n) > -1 || n.indexOf(all[j].name) > -1)) return all[j].id;
    }
    return null;
  }

  w.WASALHA = {
    matchCatalog: matchCatalog,
    CFG: CFG, FB: FB, DB: DB, STATUS: STATUS,
    money: money, uid: uid, periodSummary: periodSummary,
    loadFirebase: loadFirebase,
    auth: function () { return auth; }
  };
})(window);
