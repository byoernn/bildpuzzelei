# Bildpuzzelei

Ein Puzzle aus jedem Bild: Startmotiv, Foto, Screenshot oder Kamerabild. Das Spiel zerschneidet das Bild in klassische Teile mit Nasen und Löchern. Weitere Muster (wellig, unregelmäßig, Waben) folgen nach Version 1. Das Bild bleibt auf dem Gerät. Läuft offline als Web-App und in der TrueGames-App. Ohne Werbung, ohne Käufe, ohne Tracking.

Status: M1 Schneide-Labor fertig. In Arbeit: M2 Spielbar.

Doku: [docs/README.md](docs/README.md)

## Entwickeln

- Node 20 oder neuer, keine Abhängigkeiten.
- `npm test` prüft den Generator (1000 Startwerte, etwa 30 s). `BP_SEEDS=20 npm test` ist schneller.
- `npm run lab` startet das Schneide-Labor auf http://localhost:8080/lab/.
- `node tools/check-browsers.mjs` vergleicht die Prüfsummen in Node und in den Browsern von Playwright.
