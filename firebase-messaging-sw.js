/* وصلها — Service Worker للإشعارات (FCM + تنبيهات المتصفح) */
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

var messaging = firebase.messaging();

messaging.onBackgroundMessage(function (payload) {
  var n = (payload && payload.notification) || {};
  var d = (payload && payload.data) || {};
  return self.registration.showNotification(n.title || d.title || 'وصلها', {
    body: n.body || d.body || '',
    icon: 'assets/brand/app-icon-192.png',
    badge: 'assets/brand/app-icon-96.png',
    dir: 'rtl',
    lang: 'ar',
    tag: d.orderId || 'wasalha',
    data: { url: d.url || './' }
  });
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
