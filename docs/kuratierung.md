# Kuratierung für den TrueGames-Katalog

Prüfung nach `truegames-catalog/CONTRIBUTING.md` (Stand `main`, 22.12.2026).
Geprüft am 22.12.2026 auf `https://bildpuzzelei.byoernn.workers.dev/`. Erste Prüfung mit Commit 0220fa4. Neu geprüft mit Commit 0a57a8e (Tipp, achter Erfolg) und 1d5c1b8 (Drehanimation, Töne, Schalter für Ton und Vibration). Mit f19ad0f (Tastatur, zweiter Schatten) liefen alle Unit- und E2E-Tests erneut grün; Netz, Speicher und Fortschritt sind unverändert. Mit dem Stand „Sperre und Bereich“ ebenso; die Katalogbilder sind neu erzeugt (neue Leiste mit Schloss). Den Commit trägt der Katalog-Eintrag als `iapCheckedVersion`.
Der Entwurf des Eintrags liegt in [katalog/eintrag.json](katalog/eintrag.json), Bilder in [katalog/](katalog/).
`tools/katalog-bilder.mjs` erzeugt die Bilder neu.

## Ohne Käufe

- [x] Kein Echtgeld, keine Abos, keine kaufbare Währung, keine Spenden-Wall. Der Code enthält keine Zahlungsfunktion.
- [x] Keine Spielwährung.

## Ohne Demo

- [x] Vollständiges Spiel: alle 12 Startmotive, alle Teilezahlen bis 1000, alle Zusätze, eigene Bilder. Kein Zeitlimit, kein Hinweis auf eine Vollversion.
- [x] `hasDemoOrLite: false`.

## Ohne Werbung und Tracking

- [x] Keine Werbung. `inGameAds: false`.
- [x] Kein Analytics, kein Tracking, keine Cookies. Netzwerkprüfung mit Playwright auf der Live-Adresse: Beim Spielen fragt das Spiel nur `bildpuzzelei.byoernn.workers.dev` an. `connect-src 'self'` in der CSP verhindert andere Ziele.
- [x] Diagnose (truegames-core 0.6.0): standardmäßig aus. Nur eingeschaltet sendet das Spiel technische Einträge an `/api/v1/diag` auf der eigenen Herkunft, ohne Bilder und Namen. Test `test/e2e/diag.mjs` prüft: Ausgeschaltet geht beim ganzen Puzzle keine Anfrage dorthin.
- [x] Keine Schriften, Skripte oder Audiodateien von Fremd-Hosts. Das Spiel nutzt Systemschriften und erzeugt Töne mit Web Audio. `tools/katalog-bilder.mjs` bricht ab, wenn eine Anfrage an einen anderen Host geht.

## Technik

- [x] Läuft in der Android-WebView mit Touch: geprüft mit Chrome-Geräteemulation (Pixel 7) und auf einem Android-Handy des Inhabers. Eigene Bilder brauchen in der TrueGames-App die Änderung im Branch `claude/bildauswahl` von `truegames-android` (spiel.md, 2.4). Startmotive gehen auch ohne sie.
- [x] `offline: true`: Ein Service Worker legt alle Dateien beim ersten Start in den Cache. Test `test/e2e/offline.mjs` und Prüfung der Live-Adresse ohne Netz: Start und neues Puzzle gehen.
- [x] `orientation: any`: Hoch- und Querformat mit eigener Anordnung der Ablage. `durationMin: 15` für ein Puzzle mit etwa 100 Teilen.
- [x] `saveInfo` stimmt: Bilder und Puzzle liegen in IndexedDB, Einstellungen und Erfolge in `localStorage`, alles nur auf dem Gerät.
- [x] `truegamesProgress: true`: Das Spiel schreibt `truegames.progress` v1. Eine Datei aus dem Live-Spiel nach einem gelösten Puzzle mit 100 Teilen besteht `npm run check-progress` (Stand 1d5c1b8: 3 von 8 Erfolgen, 4 Werte, 1406 Byte).
- [x] Eigene Herkunft: `bildpuzzelei.byoernn.workers.dev` (Kapitel 7.6 im Katalog).

## Inhalt und Recht

- [x] Inhalt USK 0: Landschaften, Tiere, Pflanzen, Quilts, Gemälde. Kein Chat, keine Inhalte anderer Spieler. Eigene Bilder sieht nur der Spieler selbst. `ageRating.usk: 0`, darum ist kein Hinweis im Spiel nötig.
- [x] Eigener Titel, `isOwnTitle: true`. Startmotive nur CC0 oder gemeinfrei, mit Quellenliste in `public/motive/quellen.json` und unter Info im Spiel (spiel.md, Kapitel 8).
- [x] Keine fremden Marken in Titel, Icon oder Screenshots. Die Screenshots zeigen nur Startmotive.
- [x] Kein HTML5-Portal, kein Ad-SDK.

## Bilder

| Datei | Größe | Grenze |
| --- | --- | --- |
| `icon-512.webp` | 512 × 512, 8 KB | 100 KB |
| `cover.webp` | 1600 × 900, 193 KB | 16:9, ≥ 960 px breit, 300 KB |
| `1.webp` Startseite | 1082 × 2202, 237 KB | kurze Seite ≥ 720, lange ≤ 2400, 400 KB |
| `2.webp` Puzzle einstellen | 1082 × 2202, 192 KB | wie oben |
| `3.webp` Tisch auf dem Handy | 1082 × 2202, 143 KB | wie oben |
| `4.webp` Tablet quer, 300 Teile mit Drehen | 1920 × 1200, 173 KB | wie oben |
| `5.webp` Geschafft mit Erfolgen | 1920 × 1200, 133 KB | wie oben |

`npm run validate` im Katalog besteht mit diesem Eintrag und den Bildern (Probelauf in einer Kopie, 22.12.2026).

## Re-Check

- Spätestens nach 90 Tagen und bei jedem Release neu prüfen. Dann `iapCheckedAt` und `iapCheckedVersion` anheben.
