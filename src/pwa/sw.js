// InnoSchool – Service Worker: nur für Mitteilungen aufs Handy (kein Offline-Zwischenspeicher, damit immer der aktuelle Stand angezeigt wird)
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { titel: 'InnoSchool', text: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titel || 'InnoSchool', {
    body: d.text || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.id || undefined, data: { link: d.link || '/' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var ziel = (e.notification.data && e.notification.data.link) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (liste) {
    for (var i = 0; i < liste.length; i++) {
      if ('focus' in liste[i]) { liste[i].navigate(ziel).catch(function () {}); return liste[i].focus(); }
    }
    return self.clients.openWindow(ziel);
  }));
});
