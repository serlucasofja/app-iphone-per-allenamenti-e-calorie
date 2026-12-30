// Cambia VERSION (e il numero in fondo alle impostazioni, in app.js) a ogni modifica dei file: l'app si aggiorna alla riapertura successiva
const VERSION = 'ghisa-6';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'lib.js', 'data.js', 'import.js', 'sync.js', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png', 'vendor/zxing.js', 'vendor/zxing_reader.wasm', 'vendor/barlow-condensed-latin-600-normal.woff2', 'vendor/barlow-condensed-latin-700-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ghisa-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
