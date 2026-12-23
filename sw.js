// Service Worker (architektur.md, 8.4): legt beim ersten Start alle Dateien des Spiels in den Cache.
// Danach startet das Spiel ohne Netz. Eine neue Version installiert er im Hintergrund;
// sie gilt, wenn alle Fenster des Spiels geschlossen waren. Sofort gilt sie nur, wenn die Seite
// 'skipWaiting' sendet (Knopf „Neue Version laden“, spiel.md 6.9).
// tools/sw-build.mjs ersetzt die nächste Zeile durch Version und Dateiliste.
const PRECACHE = /* PRECACHE */ { version: 'dev', files: [] };
const CACHE = `bildpuzzelei-${PRECACHE.version}`;
const scope = self.registration.scope;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // cache: 'reload' umgeht den HTTP-Cache, sonst mischen sich alte und neue Dateien
    await c.addAll(PRECACHE.files.map((f) => new Request(new URL(f, scope), { cache: 'reload' })));
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('bildpuzzelei-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    // Seitenaufrufe (auch mit ?test oder #/…) bekommen immer die Startseite './'.
    // Nicht 'index.html': Cloudflare leitet es auf '/' um, und eine Umleitung aus dem Cache lehnt der Browser ab.
    if (req.mode === 'navigate' && !new URL(req.url).pathname.includes('/lab/')) {
      const hit = await c.match(scope);
      if (hit) return hit;
    }
    return (await c.match(req, { ignoreSearch: true })) || fetch(req);
  })());
});
