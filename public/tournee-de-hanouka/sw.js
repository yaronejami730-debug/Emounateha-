/* Tournée de Hanouka — service de l'application installée : notifications (heure de départ, repartir, retour) et page disponible même avec un mauvais réseau. */
'use strict';
var CACHE = 'tournee-hanouka-v19';
var COQUILLE = ['/tournee-de-hanouka/', '/tournee-de-hanouka/tournee.css?v=14', '/tournee-de-hanouka/tournee.js?v=24', '/tournee-de-hanouka/circuit.js?v=12', '/tournee-de-hanouka/vendor/leaflet.js', '/tournee-de-hanouka/vendor/leaflet.css', '/tournee-de-hanouka/vendor/leaflet.markercluster.js', '/tournee-de-hanouka/vendor/MarkerCluster.css', '/hanouka/film.jpg', '/ecriture.css?v=21'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(COQUILLE).catch(function () {}); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== CACHE; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); })); });
// réseau d'abord (toujours la dernière version), la copie gardée seulement si le réseau ne répond pas ; jamais les API ni les tuiles de carte
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/api/') === 0) return;
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var c = r.clone(); caches.open(CACHE).then(function (x) { x.put(e.request, c); }); }
    return r;
  }).catch(function () { return caches.match(e.request).then(function (r) { return r || caches.match('/tournee-de-hanouka/'); }); }));
});
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { titre: 'Tournée de Hanouka', corps: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titre || 'Tournée de Hanouka', {
    body: d.corps || '', tag: d.tag || 'tournee', renotify: true, requireInteraction: true,
    icon: '/crm-icone-512.png', badge: '/logo-icone.png', data: { url: d.url || '/tournee-de-hanouka/' }, vibrate: [200, 100, 200]
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/tournee-de-hanouka/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (L) {
    for (var i = 0; i < L.length; i++) if (L[i].url.indexOf('/tournee-de-hanouka/') >= 0 && 'focus' in L[i]) return L[i].focus();
    return self.clients.openWindow(url);
  }));
});
