/* وصلها — Service Worker موحّد: إشعارات + كاش + تحديث تلقائي */
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyAKYn7QyEk2L6fkuzIzVQvU_44nLwH4c6g",
  authDomain: "wasalha-app-eg.firebaseapp.com",
  projectId: "wasalha-app-eg",
  storageBucket: "wasalha-app-eg.firebasestorage.app",
  messagingSenderId: "683251242974",
  appId: "1:683251242974:web:79e373d55156496a294199"
});

/* ---------- 1) الإشعارات ---------- */
try {
  var messaging = firebase.messaging();
  messaging.onBackgroundMessage(function (payload) {
    var n = (payload && payload.notification) || {};
    var d = (payload && payload.data) || {};
    return self.registration.showNotification(n.title || d.title || 'وصلها', {
      body: n.body || d.body || '',
      icon: 'assets/brand/app-icon-192.png',
      badge: 'assets/brand/app-icon-96.png',
      dir: 'rtl', lang: 'ar',
      tag: d.orderId || 'wasalha',
      data: { url: d.url || './' }
    });
  });
} catch (e) {}

self.addEventListener('push', function (e) {
  var data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) { data = {}; }
  var n = data.notification || {};
  e.waitUntil(self.registration.showNotification(n.title || data.title || 'وصلها', {
    body: n.body || data.body || '',
    icon: 'assets/brand/app-icon-192.png',
    dir: 'rtl', lang: 'ar',
    data: { url: data.url || './' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf('/wasalha/') > -1) {
        if (list[i].focus) list[i].focus();
        if (list[i].navigate) { try { list[i].navigate(target); } catch (err) {} }
        return;
      }
    }
    return clients.openWindow(target);
  }));
});

/* ---------- 2) الكاش والتحديث التلقائي ---------- */
var CACHE = 'wasalha-v2';
var CORE = ['./', 'index.html', 'assets/config.js', 'assets/catalog.js', 'assets/store-lib.js', 'assets/ui2.css', 'assets/app.js'];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(CORE.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;      // firebase / nominatim / tiles: سيبه للشبكة
  if (req.mode === 'navigate') {
    // الصفحات: من الشبكة الأول عشان أي تحديث يبان فورًا
    e.respondWith(fetch(req).then(function (r) {
      var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); });
      return r;
    }).catch(function () { return caches.match(req).then(function (m) { return m || caches.match('index.html'); }); }));
    return;
  }
  // الملفات: من الشبكة الأول (عشان أي تحديث يوصل)، والكاش احتياطي لما النت يقطع
  e.respondWith(fetch(req).then(function (r) {
    if (r && r.ok) { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); }
    return r;
  }).catch(function () { return caches.match(req); }));
});
