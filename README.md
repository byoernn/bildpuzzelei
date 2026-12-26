# Bildpuzzelei

Ein Puzzle aus jedem Bild: Startmotiv, Foto, Screenshot oder Kamerabild. Das Spiel zerschneidet das Bild in klassische Teile mit Nasen und Löchern. Weitere Muster (wellig, unregelmäßig, Waben) folgen nach Version 1. Das Bild bleibt auf dem Gerät. Läuft offline als Web-App und in der TrueGames-App. Ohne Werbung, ohne Käufe, ohne Tracking.

Status: Version 0.16.0, im TrueGames-Katalog. Spielbar mit Startmotiven und eigenen Bildern, startet offline, schreibt `truegames.progress`, freiwillige Diagnose aus truegames-core 0.13.0. Adresse: https://bildpuzzelei.byoernn.workers.dev/ (Cloudflare Worker: statische Dateien und die Route `/api/v1/diag`).

Doku: [docs/README.md](docs/README.md)

## Entwickeln

- Node 20 oder neuer, keine Abhängigkeiten.
- `npm test` prüft den Generator (1000 Startwerte, etwa 30 s). `BP_SEEDS=20 npm test` ist schneller.
- `npm run lab` startet den Server. Spiel: http://localhost:8080/, Schneide-Labor: http://localhost:8080/lab/.
- `npm run e2e` spielt ein Puzzle in Chromium durch (Desktop und Handy), prüft eigene Bilder und den Start ohne Netz. Braucht Playwright.
- `node tools/check-browsers.mjs` vergleicht die Prüfsummen in Node und in den Browsern von Playwright.

## Lizenz

© 2026 byoernn. Der Code und die eigenen Inhalte stehen unter der [GNU General Public License 3.0](LICENSE). Ausgenommen sind die Startmotive in `public/motive/`: Quelle und Lizenz stehen je Bild in `public/motive/quellen.json`.
