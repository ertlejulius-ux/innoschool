/* InnoSchool – Service Worker
 * Hält nur die App-Hülle (Oberfläche, Symbole) bereit, damit sich die App wie eine App öffnet.
 * Daten, Anmeldung und Dateien kommen immer frisch vom Server und werden hier NIE zwischengespeichert. */
var VERSION = 'innoschool-hülle-v1';
var HUELLE = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(HUELLE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (/\/(api|_)\//.test(url.pathname)) return;               // Schnittstelle, Dateien, Server-Verwaltung: nie anfassen
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok && url.search === '') {
        var kopie = res.clone();
        caches.open(VERSION).then(function (c) { c.put(req, kopie); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (treffer) { return treffer || caches.match('index.html'); });
    })
  );
});
