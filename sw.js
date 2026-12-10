// Offline support on GitHub Pages: the page and its files are kept after the first visit.
// Pages are fetched fresh when online (so updates arrive), the cached copy is used offline.
const CACHE = 'sprite-studio-v7';
const CORE = ['./', 'index.html', 'games.js', 'gestures.js', 'skinmaker.js', 'setmaker.js', 'palette-endesga32.json', 'manifest.webmanifest', 'icon.svg', 'fonts/fonts.css', 'tools.js', 'sheet.js', 'vendor/image-q.js', 'cartoon.html', 'cartoon.js', 'vendor/perfect-freehand.js',
  'frameworks/ce.json', 'frameworks/jv.json', 'frameworks/sb.json', 'frameworks/my.json', 'frameworks/gm.json', 'frameworks/as.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })
    .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
