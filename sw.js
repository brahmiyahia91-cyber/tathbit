// يخزّن هيكل التطبيق والمصحف والخطوط ليعمل دون إنترنت. غيّر رقم الإصدار عند كل تحديث.
const SHELL = 'tathbit-shell-v5';
const AUDIO = 'tathbit-audio-v1';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'core.js', 'manifest.webmanifest',
  'data/hafs.json', 'data/warsh.json', 'data/warsh-kufi.json', 'fonts/hafs.woff2', 'fonts/warsh.woff2', 'fonts/cairo-arabic.woff2', 'fonts/cairo-latin.woff2',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' حتى لا يُخزَّن ملف قديم من ذاكرة المتصفح مع إصدار جديد
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('tathbit-shell-') && k !== SHELL).map((k) => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

// الصوت المحفوظ: يُقدَّم من الجهاز مع دعم طلبات الأجزاء (Range) التي يشترطها آيفون
async function audio(request) {
  const hit = await caches.match(request.url, { cacheName: AUDIO, ignoreVary: true });
  if (!hit) return fetch(request);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!range) return hit;
  const blob = await hit.blob();
  const start = Number(range[1]);
  const end = range[2] ? Math.min(Number(range[2]), blob.size - 1) : blob.size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes',
      'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${blob.size}`,
    },
  });
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.hostname === 'everyayah.com') e.respondWith(audio(e.request));
  else if (url.origin === location.origin) e.respondWith(caches.match(e.request, { cacheName: SHELL }).then((hit) => hit ?? fetch(e.request)));
});
