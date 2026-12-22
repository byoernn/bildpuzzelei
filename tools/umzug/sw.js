// Ersetzt den alten Service Worker auf byoernn.github.io/bildpuzzelei/: löscht seine Caches,
// meldet sich ab und lädt offene Fenster neu, damit sie die Weiterleitung sehen.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('bildpuzzelei-')) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
  })());
});
