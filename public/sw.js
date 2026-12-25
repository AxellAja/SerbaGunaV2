/* Service worker: cache cangkang aplikasi agar cepat dibuka. Panggilan /api/* tidak pernah di-cache. */
const VERSION = 'oezytools-v1';
const SHELL = [
  '/', '/css/app.css', '/js/app.js', '/js/icons.js', '/vendor/98.css', '/vendor/ms_sans_serif.woff2', '/vendor/ms_sans_serif_bold.woff2',
  '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Halaman dan katalog: jaringan dulu supaya pembaruan langsung terlihat.
  if (req.mode === 'navigate' || url.pathname === '/catalog.json' || url.pathname === '/sw.js') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok && url.pathname !== '/sw.js') { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
          return r;
        })
        .catch(() => caches.match(req).then((m) => m || caches.match('/')))
    );
    return;
  }

  // Aset statis: pakai cache, segarkan di belakang layar.
  e.respondWith(
    caches.match(req).then((m) => {
      const net = fetch(req)
        .then((r) => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return r; })
        .catch(() => m);
      return m || net;
    })
  );
});
