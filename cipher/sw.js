/* Offline copy of the Vigenère Converter. Caches only this folder's own
   files. Typed text and keyphrases never leave the page, so they are never
   seen here. Bump VERSION when any cached file changes. */
var VERSION = 'vigenere-v3';
var FILES = ['./', 'index.html', 'cipher.css?v=3', 'cipher.js?v=3', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('vigenere-') === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
/* Network first so updates arrive when online; the cached copy when not. */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(function (res) {
    if (res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(e.request, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: false }).then(function (hit) { return hit || caches.match('index.html'); });
  }));
});
