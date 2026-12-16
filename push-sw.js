/* وصلها — service worker لإشعارات Web Push (بدون FCM)
   بيستقبل الإشعار من Cloudflare Worker وبيعرضه، ولما المستخدم يدوس عليه بيفتح لوحة المحل. */
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {
    try { data = { title: 'وصلها', body: event.data ? event.data.text() : '' }; } catch (e2) {}
  }
  var title = data.title || 'طلب جديد';
  var body = data.body || '';
  event.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: '/wasalha/assets/brand/app-icon-192.png',
    badge: '/wasalha/assets/brand/app-icon-96.png',
    dir: 'rtl',
    lang: 'ar',
    tag: data.orderId ? 'order-' + data.orderId : 'wasalha',
    renotify: true,
    data: { url: data.url || '/wasalha/dashboard.html', orderId: data.orderId || '' }
  }));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || '/wasalha/dashboard.html';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf(url) > -1 && 'focus' in list[i]) return list[i].focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
  }));
});
