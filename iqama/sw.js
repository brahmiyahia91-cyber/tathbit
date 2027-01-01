// يعمل التطبيق دون إنترنت. الشبكة أولاً حتى تصل التحديثات فوراً، والمحفوظ عند انقطاعها.
const SHELL = 'iqama-shell-v5';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'core.js', 'i18n.js', 'sync.js', 'config.js', 'manifest.webmanifest',
  'vendor/firebase-app-compat.js', 'vendor/firebase-auth-compat.js', 'vendor/firebase-firestore-compat.js',
  'fonts/cairo-arabic.woff2', 'fonts/cairo-latin.woff2', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('iqama-shell-') && k !== SHELL).map((k) => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(SHELL);
    try {
      const fresh = await fetch(e.request, { cache: 'no-cache' });
      if (fresh.ok) { await cache.put(e.request, fresh.clone()); return fresh; }
      return (await cache.match(e.request)) ?? fresh;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});
