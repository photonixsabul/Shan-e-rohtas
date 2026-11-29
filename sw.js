/* Groteins service worker.
   Bump CACHE_VERSION on every deploy that changes CSS, JS or page content. */
const CACHE_VERSION = 'v55-2026-11-29';
const CACHE_NAME = 'groteins-' + CACHE_VERSION;

/* Only long-lived, rarely-changing files are pre-cached.
   CSS and JS are deliberately NOT cache-first, so a deploy is picked up
   on the next load instead of being served stale forever. */
const CORE_ASSETS = [
  '/',
  '/logo.png',
  '/logo-footer.png',
  '/android-chrome-192x192.png',
  '/android-chrome-512x512.png',
  '/maskable-192.png',
  '/maskable-512.png'
];

const IMMUTABLE = /\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .catch(() => {})            // a single missing asset must not block install
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

/* Let the page tell a waiting worker to take over immediately. */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* Never cache the service worker or the manifest. */
  if (url.pathname === '/sw.js' || url.pathname === '/manifest.json') return;

  /* Pages, CSS and JS: network first, so a deploy shows up straight away.
     The cached copy is only a fallback for being offline. */
  if (req.mode === 'navigate' || /\.(html|css|js)$/i.test(url.pathname) || url.pathname === '/') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('/')))
    );
    return;
  }

  /* Images and fonts: serve from cache for speed, refresh in the background
     so the next load has the new file. */
  if (IMMUTABLE.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const network = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    );
    return;
  }

  event.respondWith(fetch(req).catch(() => caches.match(req)));
});
