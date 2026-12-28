/* Pescaparole – service worker: tutto in cache per giocare offline.
   Quando cambia un file, alza VERSIONE perché i telefoni scarichino la nuova copia. */
var VERSIONE = 'pescaparole-v14';
var FILE = [
  './', 'index.html', 'styles.css', 'parole.json', 'manifest.webmanifest',
  'js/logica.js', 'js/morph.js', 'js/app.js',
  'font/fredoka.woff2', 'font/nunito.woff2',
  'icone/icona.svg', 'icone/icona-192.png', 'icone/icona-512.png', 'icone/icona-maskable-512.png', 'icone/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSIONE).then(function (c) { return c.addAll(FILE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (chiavi) {
    return Promise.all(chiavi.filter(function (k) { return k !== VERSIONE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (r) {
    return r || fetch(req).then(function (res) {
      if (res.ok && res.type === 'basic') { var copia = res.clone(); caches.open(VERSIONE).then(function (c) { c.put(req, copia); }); }
      return res;
    }).catch(function () { return req.mode === 'navigate' ? caches.match('index.html') : Response.error(); });
  }));
});
