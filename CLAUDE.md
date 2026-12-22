# Hinweise für Claude

- Antworte auf Deutsch.
- Doku nach arc42 auf Deutsch, Schreibregeln in `truegames-core/docs/schreibregeln.md`. Spiel: `docs/spiel.md`. Architektur: `docs/architektur.md`. Neue Fachbegriffe zuerst ins Glossar (`docs/architektur.md`, Kapitel 12).
- Der Generator (`src/cut`) bleibt rein und deterministisch: kein `Math.random`, kein `Math.sin`, `Math.cos`, `Math.exp`, `Math.pow`. Jede Änderung an den Schnitten erhöht `gen`.
- Bilder verlassen das Gerät nie. Keine Fremd-Hosts.
- Startmotive nur mit Eintrag in `public/motive/quellen.json` und Lizenz CC0, Public Domain oder eigen.
- Committen, pushen und Cloudflare ändern nur auf ausdrückliche Anweisung des Inhabers. Geheimnisse nie ins Repo.
- Status: Design abgenommen (M0). In Arbeit: M1 Schneide-Labor.
