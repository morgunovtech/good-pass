const CACHE_NAME = 'goodpass-v32';
const STATIC_ASSETS = [
  '/',
  '/en/',
  '/uz/',
  '/ds/v1/fonts.css?v=499be680',
  '/ds/v1/tokens.css?v=50fa198d',
  '/ds/v1/base.css?v=03b78c6e',
  '/ds/v1/components.css?v=998bd07f',
  '/styles.css',
  '/app.js',
  '/sw-register.js',
  '/generator.js',
  '/wordlists.js',
  '/history.js',
  '/ds/v1/theme-init.js?v=c4e64a6b',
  '/ds/v1/lang-init.js?v=8094fba9',
  '/ds/v1/chrome.js?v=95d19695',
  '/shortcuts.js',
  '/trainer.js',
  '/guide.js',
  '/export.js',
  '/i18n.js',
  '/lib/generate.js',
  '/lib/passwordAnalyzer.js',
  '/lib/recommendations.js',
  '/lib/guide.js',
  '/lib/tabs.js',
  '/lib/i18n/index.js',
  '/lib/i18n/ru.js',
  '/lib/i18n/en.js',
  '/lib/i18n/uz.js',
  '/words/ru.txt',
  '/words/en.txt',
  '/words/uz.txt',
  '/locales/ru.json',
  '/locales/en.json',
  '/locales/uz.json',
  '/manifest.json'
];

// The copies come from the network, never from the browser's HTTP cache: until
// 1.12.1 the zone sent the modules with a 24-day max-age, and a plain addAll()
// filled a new cache with the previous release's modules under the new pages.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(STATIC_ASSETS.map((url) => new Request(url, { cache: 'reload' })))
    )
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
  const url = new URL(event.request.url);

  // Another origin is left to the browser. The page loads nothing from one since
  // 1.14.0; until then the design system's CSS and fonts came from
  // s.morgunov.tech, and the worker's own CSP (connect-src 'self', from
  // _headers) blocked its fetch() to them.
  if (url.origin !== self.location.origin) return;

  // Network-first for API calls.
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request).catch(() =>
        new Response(JSON.stringify({ error: 'Offline' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        })
      )
    );
    return;
  }

  // Cache-first for static assets.
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
