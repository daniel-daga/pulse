// Pulse service worker: keeps the game playable offline once it has loaded, and makes it installable.
// Same-origin GETs only: the leaderboard worker and Turnstile (other origins) pass through untouched,
// so posts and ranks behave as without it. Nothing here sends anything anywhere.
// Pages: network first (revalidated, 3 s, then the cached copy), so every push to main shows at the
// next start with a connection. Everything else (fonts, icons): from the cache, refreshed in the
// background, so a changed file shows one load later. Bump C only when this file's caching changes.
const C = 'pulse-1';
const PRE = ['./', 'privacy.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'icon-mask.png', 'apple-touch-icon.png', 'fonts/unbounded.woff2', 'fonts/dmsans.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(PRE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== location.origin) return;
  if (q.mode === 'navigate') {
    // only pages; anything else (e.g. /pulse without the slash, which redirects) goes to the network
    if (/(\/|\.html)$/.test(u.pathname)) e.respondWith(page(e, u));
    return;
  }
  const net = fetch(q).then(async r => { if (r.ok) await (await caches.open(C)).put(q, r.clone()); return r });
  e.waitUntil(net.catch(() => {}));
  e.respondWith(caches.match(q).then(h => h || net));
});

// one cache entry per page, without the query (?c=<id> opens the same game) and without index.html
async function page(e, u) {
  const k = new URL(u.pathname.replace(/index\.html$/, ''), u).href;
  const c = await caches.open(C);
  const net = fetch(k, { cache: 'no-cache' }).then(async r => { if (r.ok && !r.redirected) await c.put(k, r.clone()); return r });
  e.waitUntil(net.catch(() => {}));
  const hit = await c.match(k);
  if (!hit) return net;
  return Promise.race([net.then(r => r.ok ? r : hit, () => hit), new Promise(ok => setTimeout(() => ok(hit), 3000))]);
}
