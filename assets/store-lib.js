/* =====================================================================
   وصلها — طبقة التخزين والحسابات (Firestore + Auth)
   كل البيانات تحت /wasalha/... في مشروع wasalha-app-eg:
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
    apiKey: "AIzaSyAKYn7QyEk2L6fkuzIzVQvU_44nLwH4c6g",
    authDomain: "wasalha-app-eg.firebaseapp.com",
    projectId: "wasalha-app-eg",
    storageBucket: "wasalha-app-eg.firebasestorage.app",
    messagingSenderId: "683251242974",
    appId: "1:683251242974:web:79e373d55156496a294199"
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



  /* ---------- جلسة دخول REST (تشتغل لو الـSDK اتعطل أو الشبكة بطيئة) ---------- */
  var SESS_KEY = "wasalha_sess_v1", authCbs = [];
  function sessGet() { try { return JSON.parse(localStorage.getItem(SESS_KEY) || "null"); } catch (e) { return null; } }
  function sessSet(v) { try { localStorage.setItem(SESS_KEY, JSON.stringify(v)); } catch (e) {} }
  function sessClear() { try { localStorage.removeItem(SESS_KEY); } catch (e) {} }
  function sessUser() {
    var s = sessGet();
    if (!s || !s.uid) return null;
    return { uid: s.uid, email: s.email || "", providerData: [{ providerId: "password" }],
      getIdToken: function () { return sessToken(); } };
  }
  function sessToken() {
    var s = sessGet();
    if (!s) return Promise.resolve("");
    if (s.idToken && Date.now() < (s.exp || 0) - 60000) return Promise.resolve(s.idToken);
    if (!s.refreshToken) return Promise.resolve(s.idToken || "");
    return fetch("https://securetoken.googleapis.com/v1/token?key=" + FB.apiKey, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(s.refreshToken)
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.id_token) return "";
      s.idToken = j.id_token; s.refreshToken = j.refresh_token || s.refreshToken;
      s.exp = Date.now() + Number(j.expires_in || 3600) * 1000; sessSet(s);
      return s.idToken;
    }).catch(function () { return ""; });
  }
  function fbCode(j) {
    var m = (j && j.error && j.error.message) || "";
    return m.toLowerCase().replace(/_/g, "-");
  }
  function restAuth(kind, body) {
    return fetch("https://identitytoolkit.googleapis.com/v1/accounts:" + kind + "?key=" + FB.apiKey, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); });
  }
  function restSignIn(email, pw) {
    return restAuth("signInWithPassword", { email: email, password: pw, returnSecureToken: true }).then(function (res) {
      if (!res.ok) { var e = new Error((res.j && res.j.error && res.j.error.message) || "auth-failed"); e.code = fbCode(res.j); throw e; }
      sessSet({ uid: res.j.localId, email: res.j.email, idToken: res.j.idToken, refreshToken: res.j.refreshToken,
        exp: Date.now() + Number(res.j.expiresIn || 3600) * 1000 });
      fireAuth();
      return { user: sessUser() };
    });
  }
  function restSignUp(email, pw) {
    return restAuth("signUp", { email: email, password: pw, returnSecureToken: true }).then(function (res) {
      if (!res.ok) { var e = new Error((res.j && res.j.error && res.j.error.message) || "auth-failed"); e.code = fbCode(res.j); throw e; }
      sessSet({ uid: res.j.localId, email: res.j.email, idToken: res.j.idToken, refreshToken: res.j.refreshToken,
        exp: Date.now() + Number(res.j.expiresIn || 3600) * 1000 });
      fireAuth();
      return { user: sessUser() };
    });
  }
  function restReset(email) {
    return restAuth("sendOobCode", { requestType: "PASSWORD_RESET", email: email }).then(function (res) {
      if (!res.ok) { var e = new Error((res.j && res.j.error && res.j.error.message) || "reset-failed"); e.code = fbCode(res.j); throw e; }
      return true;
    });
  }
  function fireAuth() {
    var u = curUser();
    authCbs.forEach(function (cb) { try { cb(u); } catch (e) {} });
  }
  function withTimeout(p, ms) {
    return new Promise(function (res, rej) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; var e = new Error("timeout"); e.__timeout = true; rej(e); } }, ms);
      p.then(function (v) { if (!done) { done = true; clearTimeout(t); res(v); } },
             function (e) { if (!done) { done = true; clearTimeout(t); rej(e); } });
    });
  }
  function curUser() { return sessUser() || (auth && auth.currentUser) || null; }

  var authShim = {
    get currentUser() { return curUser(); },
    onAuthStateChanged: function (cb) {
      authCbs.push(cb);
      if (ready && auth) {
        try {
          auth.onAuthStateChanged(function (u) { if (!sessGet()) cb(u); }, function () {});
        } catch (e) {}
      }
      var u0 = curUser();
      setTimeout(function () { if (!sessGet() || u0) cb(u0); }, 0);
      return function () {};
    },
    signInWithEmailAndPassword: function (em, pw) {
      if (ready && auth) {
        return withTimeout(auth.signInWithEmailAndPassword(em, pw), 6000).catch(function (e) {
          if (e && e.__timeout) return restSignIn(em, pw);
          throw e;
        });
      }
      return restSignIn(em, pw);
    },
    createUserWithEmailAndPassword: function (em, pw) {
      if (ready && auth) {
        return withTimeout(auth.createUserWithEmailAndPassword(em, pw), 6000).catch(function (e) {
          if (e && e.__timeout) return restSignUp(em, pw);
          throw e;
        });
      }
      return restSignUp(em, pw);
    },
    sendPasswordResetEmail: function (em) {
      if (ready && auth) {
        return withTimeout(auth.sendPasswordResetEmail(em, { url: location.origin + location.pathname }), 6000).catch(function (e) {
          if (e && e.__timeout) return restReset(em);
          throw e;
        });
      }
      return restReset(em);
    },
    signOut: function () {
      sessClear();
      fireAuth();
      if (ready && auth) return auth.signOut().catch(function () {});
      return Promise.resolve();
    },
    signInWithPopup: function (p) {
      if (ready && auth) return auth.signInWithPopup(p);
      var e = new Error("الدخول بجوجل مش متاح دلوقتي — استخدم الإيميل وكلمة السر.");
      e.code = "auth/unavailable";
      return Promise.reject(e);
    },
    signInWithRedirect: function (p) {
      if (ready && auth) return auth.signInWithRedirect(p);
      return Promise.reject(new Error("auth/unavailable"));
    },
    getRedirectResult: function () {
      if (ready && auth) return auth.getRedirectResult();
      return Promise.resolve(null);
    },
    GoogleAuthProvider: function () {
      if (ready && auth && w.firebase && w.firebase.auth && w.firebase.auth.GoogleAuthProvider) return new w.firebase.auth.GoogleAuthProvider();
      return null;
    }
  };

  /* ---------- طبقة REST: بتشتغل حتى لو الـSDK مش قادر يوصل للـFirestore ---------- */
  var PROJECT = FB.projectId;
  function tok() {
    var ss = sessGet();
    if (ss && ss.uid) return sessToken();
    var u = auth && auth.currentUser;
    if (!u) return Promise.resolve('');
    return u.getIdToken().catch(function () { return ''; });
  }
  function toFsVal(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsVal) } };
    if (typeof v === 'object') {
      var f = {}; Object.keys(v).forEach(function (k) { if (v[k] !== undefined) f[k] = toFsVal(v[k]); });
      return { mapValue: { fields: f } };
    }
    return { stringValue: String(v) };
  }
  function fromFsVal(v) {
    if (!v || typeof v !== 'object') return null;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('booleanValue' in v) return !!v.booleanValue;
    if ('timestampValue' in v) return v.timestampValue;
    if ('nullValue' in v) return null;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFsVal);
    if ('mapValue' in v) {
      var o = {}, f = v.mapValue.fields || {};
      Object.keys(f).forEach(function (k) { o[k] = fromFsVal(f[k]); });
      return o;
    }
    return null;
  }
  function docToObj(d) {
    if (!d || !d.name) return null;
    var o = fromFsVal({ mapValue: { fields: d.fields || {} } }) || {};
    if (!o.id) o.id = d.name.split('/').pop();
    return o;
  }
  function rurl(path, extra) {
    return 'https://firestore.googleapis.com/v1/projects/' + PROJECT +
      '/databases/(default)/documents/' + path + '?key=' + FB.apiKey + (extra || '');
  }
  function rcall(url, opt) {
    return tok().then(function (t) {
      opt = opt || {};
      opt.headers = Object.assign({ 'Content-Type': 'application/json' }, opt.headers || {});
      if (t) opt.headers.Authorization = 'Bearer ' + t;
      return fetch(url, opt).then(function (r) {
        if (!r.ok) return { status: r.status, body: null };
        return r.json().then(function (b) { return { status: r.status, body: b }; }).catch(function () { return { status: r.status, body: {} }; });
      });
    }).catch(function () { return { status: 0, body: null }; });
  }
  function rGetDoc(path) {
    return rcall(rurl(path)).then(function (r) {
      if (r.status === 404) return { ok: true, doc: null };
      if (r.status !== 200 || !r.body) return { ok: false, doc: null };
      return { ok: true, doc: docToObj(r.body) };
    });
  }
  function rList(path, size) {
    return rcall(rurl(path, '&pageSize=' + (size || 300))).then(function (r) {
      if (r.status !== 200 || !r.body) return null;
      return (r.body.documents || []).map(docToObj).filter(Boolean);
    });
  }
  function rQuery(parent, sq) {
    return rcall('https://firestore.googleapis.com/v1/projects/' + PROJECT +
      '/databases/(default)/documents/' + parent + ':runQuery?key=' + FB.apiKey,
      { method: 'POST', body: JSON.stringify({ structuredQuery: sq }) }).then(function (r) {
      if (r.status !== 200 || !Array.isArray(r.body)) return null;
      return r.body.filter(function (x) { return x.document; }).map(function (x) { return docToObj(x.document); }).filter(Boolean);
    });
  }
  function maskPath(k) {
    // أسماء حقول فيها عربي أو مسافات أو | لازم تتحاط بعلامات تنصيص في updateMask
    return /^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : '`' + String(k).replace(/`/g, '') + '`';
  }
  function rPatch(path, obj, merge) {
    var fields = {};
    Object.keys(obj).forEach(function (k) { if (obj[k] !== undefined) fields[k] = toFsVal(obj[k]); });
    var extra = '';
    if (merge !== false) extra = '&' + Object.keys(fields).map(function (k) { return 'updateMask.fieldPaths=' + encodeURIComponent(maskPath(k)); }).join('&');
    return rcall(rurl(path, extra), { method: 'PATCH', body: JSON.stringify({ fields: fields }) }).then(function (r) { return r.status === 200; });
  }
  function rCreate(path, id, obj) {
    var fields = {};
    Object.keys(obj).forEach(function (k) { if (obj[k] !== undefined) fields[k] = toFsVal(obj[k]); });
    return rcall(rurl(path, '&documentId=' + encodeURIComponent(id)), { method: 'POST', body: JSON.stringify({ fields: fields }) }).then(function (r) { return r.status === 200; });
  }

  /* ---------- تحميل كاش + مستمعين لحظيين ---------- */
  function sync(cb) {
    if (!ready) { if (cb) cb(false); return; }
    var u = curUser();
    var ADMIN = ((CFG.admin || {}).uid) || "";
    var finished = false;
    function finish(okFlag) {
      if (finished) return; finished = true;
      if (cb) cb(okFlag !== false);
      notify();
    }
    var timer = setTimeout(function () { finish(true); }, 9000);
    var jobs = [], merchantOk = true;
    if (u) {
      jobs.push(rGetDoc("wasalha/merchants/list/" + u.uid).then(function (r) {
        merchantOk = r.ok;
        if (r.ok && r.doc) cache.stores[u.uid] = r.doc;
      }));
    }
    jobs.push(rList("wasalha/merchants/list").then(function (a) {
      if (!a) return;
      a.forEach(function (o) { if (o && o.id) cache.stores[o.id] = o; });
    }));
    var oq;
    if (u && u.uid !== ADMIN) {
      oq = rQuery("wasalha/orders", {
        from: [{ collectionId: "list" }],
        where: { fieldFilter: { field: { fieldPath: "shopUid" }, op: "EQUAL", value: { stringValue: u.uid } } },
        limit: 300
      });
    } else {
      oq = rQuery("wasalha/orders", {
        from: [{ collectionId: "list" }],
        orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }],
        limit: 300
      });
    }
    jobs.push(oq.then(function (a) {
      if (!a) return;
      cache.orders = a.sort(function (x, y) { return String(y.createdAt || "").localeCompare(String(x.createdAt || "")); });
    }));
    jobs.push(rList("wasalha/shops/items").then(function (a) {
      if (!a) return;
      a.forEach(function (d) { cache.stock[d.id] = d; });
    }));
    jobs.push(rList("wasalha/payouts/list").then(function (a) {
      if (!a) return;
      a.forEach(function (d) { cache.statements[d.id] = d; });
    }));
    Promise.all(jobs).then(function () {
      clearTimeout(timer);
      finish(merchantOk);
      startLive(u, ADMIN);
    }).catch(function () { clearTimeout(timer); finish(merchantOk); });
  }

  /* التحديث اللحظي (لو الـSDK قادر يوصل) — مش شرط لظهور الصفحة */
  function startLive(u, ADMIN) {
    try {
      var merchantQuery = (u && u.uid !== ADMIN);
      (merchantQuery ? ref("orders", "list").where("shopUid", "==", u.uid).limit(50)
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
    } catch (e) {}
  }

  /* ---------- واجهة متزامنة على الكاش ---------- */
  var DB = {
    stores: function () { return cache.stores; },
    store: function (id) { return cache.stores[id] || null; },
    saveStore: function (s) {
      cache.stores[s.id] = s;
      if (curUser()) rPatch("wasalha/merchants/list/" + s.id, s, true).then(function (ok) {
        if (!ok) ref("merchants", "list", s.id).set(s, { merge: true }).catch(function () {});
      });
      notify(); return true;
    },
    orders: function () { return cache.orders; },
    ordersOf: function (shopId) { return cache.orders.filter(function (o) { return o.storeId === shopId; }); },
    addOrder: function (o) {
      cache.orders.unshift(o);
      if (curUser()) rCreate("wasalha/orders/list", o.id, o).then(function (ok) {
        if (!ok) ref("orders", "list", o.id).set(o).catch(function () {});
      });
      notify(); return o;
    },
    setOrderStatus: function (id, st) {
      var o = cache.orders.filter(function (x) { return x.id === id; })[0];
      if (o) { o.status = st; o.statusAt = new Date().toISOString(); }
      if (curUser()) {
        var at = new Date().toISOString();
        rPatch("wasalha/orders/list/" + id, { status: st, statusAt: at }, true).then(function (ok) {
          if (!ok) ref("orders", "list", id).update({ status: st, statusAt: at }).catch(function () {});
        });
      }
      notify(); return cache.orders;
    },
    stockOf: function (shopId) { return cache.stock[shopId] || {}; },
    setStock: function (shopId, itemId, patch) {
      var s = cache.stock[shopId] || (cache.stock[shopId] = {});
      s[itemId] = Object.assign(s[itemId] || {}, patch);
      if (curUser()) {
        var one = {}; one[itemId] = s[itemId];
        rPatch("wasalha/shops/items/" + shopId, one, true).then(function (ok) {
          if (!ok) ref("shops", "items", shopId).set(s, { merge: true }).catch(function () {});
        });
      }
      notify(); return s[itemId];
    },
    // منيو المحل: بيتحفظ في wasalha/shops/items/{storeId}.__menu كـ JSON string
    loadMenu: function (storeId, cb) {
      rGetDoc("wasalha/shops/items/" + storeId).then(function (r) {
        var m = null;
        try { m = r && r.doc && r.doc.__menu ? JSON.parse(r.doc.__menu) : null; } catch (e) { m = null; }
        cb(m && m.length ? m : null);
      }).catch(function () { cb(null); });
    },
    saveMenu: function (storeId, sections) {
      var payload = { __menu: JSON.stringify(sections) };
      return rPatch("wasalha/shops/items/" + storeId, payload, true).then(function (ok) {
        if (!ok && ready) return ref("shops", "items", storeId).set(payload, { merge: true }).then(function () { return true; }).catch(function () { return false; });
        return ok;
      });
    },
    statements: function () { return cache.statements; },
    markCollected: function (shopId, month, by) {
      var id = shopId + "_" + month;
      cache.statements[id] = { collected: true, at: new Date().toISOString(), by: by || "admin", shopId: shopId, month: month };
      if (curUser()) rPatch("wasalha/payouts/list/" + id, cache.statements[id], true).then(function (ok) {
        if (!ok) ref("payouts", "list", id).set(cache.statements[id]).catch(function () {});
      });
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
    return Math.round(Number(n) || 0).toLocaleString("en-US") + " " + cur;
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
    auth: function () { return authShim; },
    curUser: curUser, session: { get: sessGet, clear: sessClear },
    ready: function () { return ready; },
    loadFirebase: function (cb) { init().then(function (ok) { if (ok && auth) { try { seedCatalog(); } catch (e) {} } cb(ok); }); }
  };
})(window);
