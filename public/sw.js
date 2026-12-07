// The offline copy of plan.kontoro.app (registered by src/ui/main.ts on that site only). The app is one file, so
// once visited it works offline. The page: network first, so a new version shows as soon as you are online, and
// the saved copy when offline. The site's other files (icons, manifest): the saved copy, refreshed in the
// background. Nothing else is stored: inputs stay in the page's localStorage, and the accounts (/api/) are never answered from here.
const CACHE = 'future-money-v1';
const CORE = ['./', './manifest.webmanifest', './favicon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const keep = (key, res) => { if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); } return res; };

self.addEventListener('fetch', e => {
  const r = e.request;
  const u = new URL(r.url);
  // the accounts (/api/) always go to the server: never a saved answer
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => keep('./', res)).catch(() => caches.match('./').then(hit => hit || Response.error())));
    return;
  }
  e.respondWith(caches.match(r).then(hit => {
    const net = fetch(r).then(res => keep(r, res));
    if (hit) { net.catch(() => {}); return hit; }
    return net;
  }));
});
