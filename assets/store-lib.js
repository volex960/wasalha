/* =====================================================================
   وصلها — طبقة التخزين والحسابات (Firestore + Auth)
   كل البيانات تحت /wasalha/... في مشروع kzmed-directory:
     wasalha/merchants/list/{uid}   حساب المحل
     wasalha/catalog/stores/{id}    كتالوج المحلات والأصناف
     wasalha/orders/list/{orderId}  الطلبات
     wasalha/shops/items/{shopId}   المخزون
     wasalha/payouts/list/{shopId_month}  كشوف العمولة
   الواجهة متزامنة (كاش في الميموري) والتحديث لحظي بـ onSnapshot،
   عشان الصفحات تشتغل من غير await.
   ===================================================================== */
(function (w) {
  "use strict";
  var CFG = w.WASALHA_CONFIG || {};
  var FB = {
    apiKey: "AIzaSyDIVZ14AOaeOTT2jDZb6IVBKANl73OayPw",
    authDomain: "kzmed-directory.firebaseapp.com",
    projectId: "kzmed-directory",
    storageBucket: "kzmed-directory.firebasestorage.app",
    messagingSenderId: "834132001116",
    appId: "1:834132001116:web:79e373d55156496a294199"
  };
  var auth = null, db = null, ready = false, fs = null;
  var cache = { stores: {}, orders: [], stock: {}, statements: {} };
  var listeners = [];

  function notify() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }
  function onChange(f) { listeners.push(f); }

  /* ---------- تحميل SDK ---------- */
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
  }
  function init() {
    return loadScript("https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js")
      .then(function () { return loadScript("https://www.gstatic.com/firebasejs/9.23.0/firebase-auth-compat.js"); })
      .then(function () { return loadScript("https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore-compat.js"); })
      .then(function () {
        if (!w.firebase.apps.length) w.firebase.initializeApp(FB);
        auth = w.firebase.auth(); db = w.firebase.firestore(); fs = w.firebase.firestore;
        ready = true;
        return true;
      })
      .catch(function () { return false; });
  }

  function ref(kind, sub, id) {
    // wasalha/{kind}/{sub}/{id}
    var c = db.collection("wasalha").doc(kind).collection(sub);
    return id ? c.doc(id) : c;
  }

  /* ---------- تحميل كاش + مستمعين لحظيين ---------- */
  function sync(cb) {
    if (!ready) { if (cb) cb(false); return; }
    var jobs = [];
    // مستند المحل نفسه (مسموح لصاحبه) — الأولوية دي عشان القواعد بتسمح بيه بس
    var u = auth && auth.currentUser;
    if (u) jobs.push(ref("merchants", "list", u.uid).get().then(function (d) {
      if (d.exists) cache.stores[u.uid] = d.data();
    }).catch(function () {}));
    // قائمة كل المحلات — للأدمن بس، لو اترفضت بنكمل عادي
    jobs.push(ref("merchants", "list").get().then(function (snap) {
      snap.forEach(function (d) { cache.stores[d.id] = d.data(); });
    }).catch(function () {}));
    var ADMIN = ((CFG.admin || {}).uid) || "";
    var uNow = auth && auth.currentUser;
    var merchantQuery = (uNow && uNow.uid !== ADMIN);
    var oq = merchantQuery
      ? ref("orders", "list").where("shopUid", "==", uNow.uid).limit(300)
      : ref("orders", "list").orderBy("createdAt", "desc").limit(300);
    jobs.push(oq.get().then(function (snap) {
      var a = []; snap.forEach(function (d) { a.push(Object.assign({ id: d.id }, d.data())); });
      cache.orders = a.sort(function (x, y) { return String(y.createdAt || "").localeCompare(String(x.createdAt || "")); });
    }).catch(function () { /* مش مسموح */ }));
    jobs.push(ref("shops", "items").get().then(function (snap) {
      snap.forEach(function (d) { cache.stock[d.id] = d.data(); });
    }).catch(function () {}));
    jobs.push(ref("payouts", "list").get().then(function (snap) {
      snap.forEach(function (d) { cache.statements[d.id] = d.data(); });
    }).catch(function () {}));
    Promise.all(jobs).then(function () {
      if (cb) cb(true);
      notify();
      // لحظي
      (merchantQuery ? ref("orders", "list").where("shopUid", "==", (auth.currentUser || {}).uid).limit(50)
                     : ref("orders", "list").orderBy("createdAt", "desc").limit(50))
        .onSnapshot(function (snap) {
          var changed = false;
          snap.docChanges().forEach(function (ch) {
            var o = Object.assign({ id: ch.doc.id }, ch.doc.data());
            var i = cache.orders.findIndex(function (x) { return x.id === o.id; });
            if (i > -1) cache.orders[i] = o; else cache.orders.unshift(o);
            changed = true;
            if (ch.type === "added" && typeof w.onNewOrder === "function") { try { w.onNewOrder(o); } catch (e) {} }
          });
          if (changed) notify();
        }, function () {});
      ref("merchants", "list").onSnapshot(function (snap) {
        snap.forEach(function (d) { cache.stores[d.id] = d.data(); });
        notify();
      }, function () {});
    });
  }

  /* ---------- واجهة متزامنة على الكاش ---------- */
  var DB = {
    stores: function () { return cache.stores; },
    store: function (id) { return cache.stores[id] || null; },
    saveStore: function (s) {
      cache.stores[s.id] = s;
      if (ready) ref("merchants", "list", s.id).set(s, { merge: true }).catch(function () {});
      notify(); return true;
    },
    orders: function () { return cache.orders; },
    ordersOf: function (shopId) { return cache.orders.filter(function (o) { return o.storeId === shopId; }); },
    addOrder: function (o) {
      cache.orders.unshift(o);
      if (ready) ref("orders", "list", o.id).set(o).catch(function () {});
      notify(); return o;
    },
    setOrderStatus: function (id, st) {
      var o = cache.orders.filter(function (x) { return x.id === id; })[0];
      if (o) { o.status = st; o.statusAt = new Date().toISOString(); }
      if (ready) ref("orders", "list", id).update({ status: st, statusAt: new Date().toISOString() }).catch(function () {});
      notify(); return cache.orders;
    },
    stockOf: function (shopId) { return cache.stock[shopId] || {}; },
    setStock: function (shopId, itemId, patch) {
      var s = cache.stock[shopId] || (cache.stock[shopId] = {});
      s[itemId] = Object.assign(s[itemId] || {}, patch);
      if (ready) ref("shops", "items", shopId).set(s, { merge: true }).catch(function () {});
      notify(); return s[itemId];
    },
    statements: function () { return cache.statements; },
    markCollected: function (shopId, month, by) {
      var id = shopId + "_" + month;
      cache.statements[id] = { collected: true, at: new Date().toISOString(), by: by || "admin", shopId: shopId, month: month };
      if (ready) ref("payouts", "list", id).set(cache.statements[id]).catch(function () {});
      notify();
    }
  };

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
    return Math.round(Number(n) || 0).toLocaleString("ar-EG") + " " + cur;
  }
  function periodSummary(orders, days) {
    var since = Date.now() - (days || 30) * 864e5;
    var list = orders.filter(function (o) { return new Date(o.createdAt).getTime() >= since && o.status !== "canceled"; });
    var total = list.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0);
    var pct = Number(CFG.commission_percent || 5);
    return { count: list.length, total: total, commission: Math.round(total * pct) / 100, orders: list };
  }
  function matchCatalog(name) {
    var all = w.WASALHA_STORES || [], n = String(name || "").trim();
    for (var i = 0; i < all.length; i++) if (all[i].name.trim() === n) return all[i].id;
    for (var j = 0; j < all.length; j++) if (n && (all[j].name.indexOf(n) > -1 || n.indexOf(all[j].name) > -1)) return all[j].id;
    return null;
  }
  function seedCatalog() {
    // ينشر كتالوج المحلات على Firestore مرة واحدة (قراءة للكل)
    if (!ready || !(w.WASALHA_STORES || []).length) return;
    var c = ref("catalog", "stores");
    w.WASALHA_STORES.forEach(function (s) {
      c.doc(s.id).set({ name: s.name, cat: s.cat, phones: s.phones || [], menu: s.menu || [], updatedAt: new Date().toISOString() }, { merge: true }).catch(function () {});
    });
  }

  w.WASALHA = {
    FB: FB, CFG: CFG, DB: DB, STATUS: STATUS, cache: cache,
    money: money, periodSummary: periodSummary, matchCatalog: matchCatalog,
    init: init, sync: sync, onChange: onChange, seedCatalog: seedCatalog,
    auth: function () { return auth; },
    ready: function () { return ready; },
    loadFirebase: function (cb) { init().then(function (ok) { if (ok && auth) { try { seedCatalog(); } catch (e) {} } cb(ok); }); }
  };
})(window);
