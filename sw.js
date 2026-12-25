// Service Worker (architektur.md, 8.4): legt beim ersten Start alle Dateien des Spiels in den Cache.
// Danach startet das Spiel ohne Netz. Eine neue Version installiert er im Hintergrund;
// sie gilt, wenn alle Fenster des Spiels geschlossen waren. Sofort gilt sie nur, wenn die Seite
// 'skipWaiting' sendet (Knopf „Neue Version laden“, spiel.md 6.9).
// tools/sw-build.mjs füllt Version, Dateiliste und Fingerabdrücke.
const VERSION = 'dev';
const FILES = [];
const HASHES = {};
const CACHE = `bildpuzzelei-${VERSION}`;
const scope = self.registration.scope;

// Kurz nach einem Deploy liefert Cloudflare einzelne Dateien noch in der alten Fassung. Darum zählt nur eine Datei mit
// passendem Fingerabdruck. Passt sie nach drei Versuchen nicht, scheitert die Installation, und die bisherige Version bleibt.
// Der Browser versucht es beim nächsten Prüfen auf Updates neu.
async function load(file, tries = 3) {
  // cache: 'reload' umgeht den Browser-Cache
  const res = await fetch(new Request(file, { cache: 'reload' }));
  if (res.ok) {
    const sum = await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer());
    const hex = [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (HASHES[file] && hex.startsWith(HASHES[file])) return res;
  }
  if (tries <= 1) throw new Error('Falsche Fassung: ' + file);
  await new Promise((r) => setTimeout(r, 1500));
  return load(file, tries - 1);
}

// Erst alle Dateien prüfen, dann speichern
self.addEventListener('install', (e) => {
  e.waitUntil(Promise.all(FILES.map(async (f) => [f, await load(f)]))
    .then((list) => caches.open(CACHE).then((c) => Promise.all(list.map(([f, res]) => c.put(f, res))))));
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
