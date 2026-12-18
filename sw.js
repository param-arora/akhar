// Keeps a copy of the app and its fonts on the phone, so it opens with no internet.
// Online, the newest version is always fetched first.
const CACHE = 'akhar-1';
const FONTS = 'https://fonts.googleapis.com/css2?family=Baloo+Paaji+2:wght@600;700&family=Inter:wght@400;600;700&family=Noto+Sans+Gurmukhi:wght@400;600&display=swap';
const isFont = (url) => url.startsWith('https://fonts.googleapis.com/') || url.startsWith('https://fonts.gstatic.com/');

async function keepFonts(cache) {
  const res = await fetch(FONTS); if (!res.ok) return;
  await cache.put(FONTS, res.clone());
  const css = await res.text();
  // Only the Latin and Gurmukhi parts of each font are used
  const urls = css.split('/*').filter((b) => /^ (latin|gurmukhi) \*\//.test(b)).map((b) => (b.match(/url\((https:[^)]+)\)/) || [])[1]).filter(Boolean);
  await Promise.all([...new Set(urls)].map(async (u) => { const r = await fetch(u); if (r.ok) await cache.put(u, r); }));
}
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.put('./', await fetch('./', { cache: 'no-cache' }));
  await keepFonts(cache).catch(() => { });   // the app still works without its fonts
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('akhar-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  if (r.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE), kept = await cache.match('./');
      const fresh = fetch(r).then(async (res) => { if (res.ok) await cache.put('./', res.clone()); return res; });
      if (!kept) return fresh;
      e.waitUntil(fresh.catch(() => { }));
      // A weak signal should not hold the app up: after 3 seconds the kept copy opens
      return Promise.race([fresh.then((x) => x.ok ? x : kept).catch(() => kept), new Promise((ok) => setTimeout(() => ok(kept.clone()), 3000))]);
    })());
  } else if (isFont(r.url)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE), kept = await cache.match(r.url); if (kept) return kept;
      const res = await fetch(r); if (res.ok || res.type === 'opaque') await cache.put(r.url, res.clone()); return res;
    })());
  }
});
