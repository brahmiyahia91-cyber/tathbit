// يخزّن هيكل التطبيق والمصحف والخطوط ليعمل دون إنترنت. غيّر رقم الإصدار عند كل تحديث.
const SHELL = 'tathbit-shell-v3';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'core.js', 'manifest.webmanifest',
  'data/hafs.json', 'data/warsh.json', 'data/warsh-kufi.json', 'fonts/hafs.woff2', 'fonts/warsh.woff2', 'fonts/cairo-arabic.woff2', 'fonts/cairo-latin.woff2',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('tathbit-shell-') && k !== SHELL).map((k) => caches.delete(k)),
  )));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { cacheName: SHELL }).then((hit) => hit ?? fetch(e.request)));
});
