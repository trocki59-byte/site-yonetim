// SiteDefter Service Worker — App Shell çevrimdışı önbellek
// Firebase CDN ve harici istekleri doğrudan ağa bırakır.

const CACHE_NAME = 'sitedefter-v2';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './favicon.svg',
  './manifest.webmanifest',
  './js/app.js',
  './js/icons.js',
  './js/utils.js',
  './js/charts.js',
  './js/firebase.js',
  './js/db.js',
  './js/seed.js',
  './js/views/dashboard.js',
  './js/views/units.js',
  './js/views/dues.js',
  './js/views/payments.js',
  './js/views/expenses.js',
  './js/views/accounts.js',
  './js/views/meters.js',
  './js/views/tickets.js',
  './js/views/directory.js',
  './js/views/governance.js',
  './js/views/amenities.js',
  './js/views/budget.js',
  './js/views/reports.js',
  './js/views/portal.js',
  './js/views/settings.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
