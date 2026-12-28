/* Offline: the whole app is stored when it is installed. Raise VERSION (and APP_VERSION in js/base.js) with every release. */
const VERSION = '0.4.12', CACHE = 'hebrew-trainer-' + VERSION, FONTS = 'hebrew-trainer-fonts';
const FILES = ['./', 'css/app.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  ...['base', 'store', 'text', 'docs', 'dict', 'hebrew', 'letters', 'words', 'session', 'suggest', 'progress', 'review', 'read', 'type', 'hands', 'sheet', 'write', 'vocab', 'trainer', 'gemini', 'guide', 'import', 'sync', 'changes', 'app'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
/* Only this app's own caches: all apps on ingoor.github.io share one cache storage */
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^hebrew-trainer-\d/.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) {
    /* Online: the newest file. Offline or slow: the stored one. */
    /* Only the app itself: another page, such as listen-test.html, must not take its place in the offline copy */
    const page = e.request.mode === 'navigate' && /\/(index\.html)?$/.test(u.pathname);
    e.respondWith((async () => {
      const c = await caches.open(CACHE), key = page ? './' : e.request;
      const stored = await c.match(key, { ignoreSearch: true });
      const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
      if (!stored) return net;
      net.catch(() => {});
      return Promise.race([net.then(r => (r.ok ? r : stored)).catch(() => stored), new Promise(ok => setTimeout(() => ok(stored), 3000))]);
    })());
  } else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname) || /^(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|tessdata\.projectnaptha\.com)$/.test(u.hostname)) {
    /* Fonts and the libraries for books and web pages never change under their address: kept from the first use on */
    e.respondWith(caches.open(FONTS).then(async c => { const hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }));
  }
});
