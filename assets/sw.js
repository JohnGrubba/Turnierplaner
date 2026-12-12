/* Turnierplaner service worker: app-shell caching, network-first for API. */
const CACHE = 'turnierplaner-v3';
const SHELL = [
  '/',
  '/styles/app.css',
  '/js/app.js',
  '/js/wizard.js',
  '/js/tournament.js',
  '/dependencies/sails.io.js',
  '/manifest.webmanifest',
  '/images/icon-192.png',
  '/images/icon-512.png',
  '/images/apple-touch-icon.png',
  '/favicon.ico',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Never cache API or socket traffic (realtime must stay live)
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io') || url.pathname.startsWith('/__')) return;
  // App code (JS/CSS) is always fetched fresh so stale bundles can never
  // break realtime behaviour; cache is only an offline fallback.
  if (url.pathname.startsWith('/js/') || url.pathname.startsWith('/styles/')) {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        if (res.ok && url.origin === location.origin) {
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('/')))
  );
});
