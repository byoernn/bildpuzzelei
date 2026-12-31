# Bildpuzzelei – Architektur

Stand: 22.12.2026 · Status: abgenommen (M0) · Gliederung: arc42 · Schreibregeln: [schreibregeln.md](schreibregeln.md)

Bildpuzzelei ist ein reines Web-Spiel ohne Server-Logik. Es nutzt den TrueGames CoreService in Version 1 nicht. Regeln, Generator, Bildschirme und Daten stehen in [spiel.md](spiel.md).

## 1. Einführung und Ziele

Bildpuzzelei zerschneidet ein beliebiges Bild in Puzzleteile. Das Bild bleibt auf dem Gerät. Das Spiel läuft offline als PWA, im Browser und in der TrueGames-App.

| Priorität | Ziel |
| --- | --- |
| 1 | Datenschutz: Bilder verlassen das Gerät nie, kein Tracking, keine Fremd-Hosts |
| 2 | Teile passen immer exakt; gleicher Startwert ergibt auf jedem Gerät dieselben Teile |
| 3 | Flüssig auf gängigen Handys: 500 Teile mit 60 fps; auf schwachen Handys mindestens 30 fps |
| 4 | Gute Touch-Bedienung in jeder Ausrichtung |
| 5 | Deutsch und Englisch ab Version 1 |

Beteiligte: der Inhaber (Entscheidungen, Startmotive, Freigaben), Spielende ab 13, die TrueGames-App als ein Weg zum Spiel.

## 2. Randbedingungen

- Web-Spiel ohne Framework-Zwang. Vorschlag: reines JavaScript mit ES-Modulen, gebündelt mit Vite oder esbuild, wie in `truegames-core`.
- Keine Laufzeit-Abhängigkeit von fremden Hosts. Schriften liegen als WOFF2 im Spiel.
- Hosting als Cloudflare Worker mit statischen Dateien unter `bildpuzzelei.byoernn.workers.dev`. Jedes Spiel braucht eine eigene Herkunft (B16). Server-Code gibt es nur für die freiwillige Diagnose (B17).
- Content-Security-Policy als Meta-Tag in `index.html`: `default-src 'self'; img-src 'self' blob: data:; worker-src 'self' blob:; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`.
- Ein Repo pro Spiel, privat angelegt. Der Inhaber schaltet es öffentlich.
- Committen, pushen und Cloudflare ändern nur auf ausdrückliche Anweisung des Inhabers.
- Kuratierungsregeln aus `truegames-catalog/CONTRIBUTING.md`.
- Bibliotheken dürfen ins Spiel, wenn ihre Lizenz frei und nachgiebig ist: MIT, ISC, BSD oder Apache 2.0. Das Spiel liefert sie selbst aus, nie von einem CDN. Der Bildschirm Info nennt jede Bibliothek mit Lizenztext. Version 1 braucht voraussichtlich keine.

## 3. Kontextabgrenzung

| Nachbar | Schnittstelle |
| --- | --- |
| Browser oder Android-WebView | Dateiauswahl, Kamera über `<input type="file">`, IndexedDB, Service Worker |
| TrueGames-App (`truegames-android`) | Zeigt das Spiel in der WebView, liest `truegames.progress`. Muss die Dateiauswahl unterstützen (spiel.md, 2.4) |
| `truegames-catalog` | Katalog-Eintrag, Format `truegames.progress` v1 |
| `truegames-core` | Keine in Version 1. Später möglich: gemeinsames Puzzeln |
| Quellen der Startmotive | Nur beim Bau. Die Motive liegen im Repo |

Nicht Teil des Systems: Konto, Server-Speicher, Bild-Upload, Rangliste.

## 4. Lösungsstrategie

- Ein reiner Generator (`src/cut`) erzeugt aus Bildgröße, Muster, Teilezahl, Zusätzen und Startwert ein Kantennetz. Jede Kante bekommt ihr Profil genau einmal. Darum passen Nachbarn immer.
- Der Generator rechnet deterministisch: eigener PRNG, getrennte Ströme, nur exakt gerundete Rechenarten.
- Ein Web Worker schneidet jedes Teil einmal in eine `ImageBitmap`. Danach bewegt das Spiel nur noch Bilder.
- Eine reine Tisch-Logik (`src/table`) verwaltet Gruppen als gemeinsame Transformation. Einrasten heißt: zwei benachbarte Gruppen haben fast dieselbe Transformation.
- Das Spiel speichert nur Parameter und Stand, nie die Teile. Beim Fortsetzen schneidet es neu.
- Canvas 2D mit vorgerenderten Teilen, Zeichnen nur bei Änderung, Hintergrund-Ebene beim Ziehen.

## 5. Bausteinsicht

| Baustein | Ordner | Aufgabe | Läuft in |
| --- | --- | --- | --- |
| Generator | `src/cut/` | PRNG, Ströme, Prüfung, Rand, Kantennetz | Worker, Node |
| Muster-Module | `src/cut/patterns/` | Raster oder Saatpunkte, Knoten, Kanten, Profile je Muster; Version 1 nur `klassisch.js` | Worker, Node |
| Tisch-Logik | `src/table/` | Gruppen, Einrasten, Rahmen, Ablage, Raster-Index, Fertig-Erkennung, Auswahl für den Tipp (`hint.js`), Bereiche (`region.js`), neue Fugen (`seam.js`), Farbsortierung (`color.js`) | Seite, Node |
| Schneider | `src/render/cutter.js` | Teile als `ImageBitmap` und Alpha-Masken | Worker |
| Zeichner | `src/render/draw.js` | Tisch zeichnen, Ebenen, Trefferprüfung | Seite |
| Bild | `src/image/` | Laden, EXIF, Verkleinern, Neu-Kodieren, Vorschaubild | Worker |
| Speicher | `src/store/` | IndexedDB, `localStorage`, `truegames.progress` | Seite |
| Oberfläche | `src/ui/` | Bildschirme, Gesten, Leiste, Ablage, Band der Diagnose (`diag.js`), Messseite `#/messen` (`messen.js`) | Seite |
| Kern (Kopie) | `src/vendor/truegames-core/`, `worker/vendor/truegames-core/` | `createDiag()` und Schwärzung (Seite), `handleDiag()` (Worker) aus truegames-core 0.14.0; nur durch `tools/vendor-core.mjs` geändert | Seite, Cloudflare |
| Worker | `worker/index.js` | Route `POST /api/v1/diag` mit `handleDiag()` aus dem Kern, weiter an `truegames-diag`; alles andere liefert Cloudflare als statische Datei | Cloudflare |
| Texte | `src/i18n/` | `de.js`, `en.js` | Seite |
| Labor | `lab/` | Schnitte ansehen, Startwert eingeben, Leistung messen | Seite, nur Entwicklung |
| Seiten-Bau | `tools/build-site.mjs` | Stellt `index.html`, `src/`, `public/`, `lab/`, `sw.js` und `_headers` in `_site` zusammen | Workers Builds, GitHub Actions |

Schnittstelle des Generators:

```js
cut({ w, h, pattern, n, extras, seed, gen = 1 }) // → Netz (spiel.md, 3.1)
pieceOutline(net, i)                            // → Liste von Bézier-Segmenten
```

Schnittstelle der Tisch-Logik:

```js
new Table(net, { drehen, seed }, stand?)  // → Tisch
table.takeFromTray(teil, x, y)            // Teil aus der Ablage auf den Tisch
table.move(gruppe, dx, dy)
table.rotate(gruppe, px, py)              // ein Drehschritt um einen Tischpunkt
table.drop(gruppe, zoom)                  // → { group, snapped, framed, done }
table.serialize()                         // → Stand (spiel.md, 7.2)
```

## 6. Laufzeitsicht

### 6.1 Neues Puzzle

1. Die Person wählt ein Bild. Der Worker lädt, dreht, verkleinert und kodiert es (spiel.md, 2.2). Die Seite speichert es in IndexedDB.
2. Die Person wählt Teilezahl, Muster und Zusätze. Die Seite ruft `cut` mit einem neuen Startwert und zeigt die Schnitte als Linien über dem Bild.
3. „Würfeln“ zieht einen neuen Startwert und wiederholt Schritt 2.
4. „Los“: Die Seite schickt Bild und Netz an den Worker. Der Worker schneidet die Teile und schickt sie in Paketen zurück.
5. Die Seite legt den Tisch an, legt die Teile in die Ablage und speichert das Puzzle.

### 6.2 Ziehen und Einrasten

1. `pointerdown` auf einem Teil: Trefferprüfung über die Alpha-Masken. Die Gruppe kommt nach oben. Der Zeichner baut die Hintergrund-Ebene.
2. `pointermove`: Die Gruppe folgt dem Finger. Jeder Frame zeichnet Ebene plus Gruppe.
3. `pointerup`: `drop` prüft die Nachbarn und den Rahmen. Bei Erfolg verschmelzen die Gruppen. Das Teil gleitet an den Platz, danach folgen Lichtlinie, Vibration und Ton.
4. 500 ms später speichert die Seite den Stand. Wird die Seite vorher versteckt (`hidden`), speichert sie sofort.

### 6.3 Fortsetzen

1. Die Seite lädt das Puzzle aus IndexedDB.
2. Sie ruft `cut` mit den gespeicherten Parametern und `gen`.
3. Der Worker schneidet die Teile neu.
4. Die Tisch-Logik lädt den Stand. Das Spiel zeigt die gespeicherte Ansicht.

## 7. Verteilungssicht

- Cloudflare Worker `bildpuzzelei` mit statischen Dateien (Workers Static Assets, Free-Plan), Adresse `https://bildpuzzelei.byoernn.workers.dev/`.
- Server-Code gibt es nur für die Diagnose (B17): `worker/index.js` beantwortet `POST /api/v1/diag`. Nur Pfade unter `/api/` laufen durch den Worker (`run_worker_first`). Alle anderen Anfragen beantwortet Cloudflare direkt aus `_site`, mit den Headern aus `_headers`.
- Die Route ist `handleDiag()` aus dem Kern (ab 0.6.1). Sie prüft Typ (`application/json`) und Größe (höchstens 64 KB). Sie setzt `service.name` selbst auf `bildpuzzelei` und leitet per Service Binding `DIAG` an den Worker `truegames-diag` weiter (Entrypoint `DiagService`).
- Für die Begrenzung bekommt der Collector nur einen Hash aus Salz, Tag und IP-Adresse, nie die IP-Adresse selbst. Das Salz ist das Secret `TG_SALT`, eine Zufallsfolge. Es liegt nur in Cloudflare, nie im Repo und in keinem Protokoll. Gesetzt am 22.12.2026 über die Cloudflare-API, auf Anweisung des Inhabers. Ohne Secret nutzt der Kern ein festes Salz; dann ließe sich der Hash einer IPv4-Adresse durchprobieren.
- Ohne Binding antwortet die Route `404 diag_disabled`. Das Spiel sendet dann nicht mehr und bietet nur die Datei an.
- Grund: Jedes Spiel braucht eine eigene Herkunft (Origin). Unter `byoernn.github.io` teilen sich alle Spiele `localStorage`, IndexedDB und den Service-Worker-Bereich. Dann überschreiben sie sich gegenseitig `truegames.progress`. Der Katalog verlangt darum eine eigene Subdomain je Spiel (`truegames-catalog`, README, Kapitel 7.6). Entscheidung des Inhabers vom 22.12.2026.
- `wrangler.toml` beschreibt den Worker. Der Build-Befehl `node tools/build-site.mjs` stellt `_site` zusammen. Workers Builds verbindet das Repo mit Cloudflare und veröffentlicht bei jedem Push auf `main`. Die Verbindung richtet der Inhaber ein.
- `_site/_headers` setzt echte HTTP-Header: CSP, `Referrer-Policy: no-referrer`, `Permissions-Policy` (Kamera, Mikrofon und Ort aus), `X-Content-Type-Options`, `frame-ancestors 'none'`. Für `sw.js` gilt `Cache-Control: no-cache`. Die Meta-Tags in `index.html` bleiben als zweite Sicherung.
- Das Spiel fragt Kamera, Ort und Mikrofon nie an. Die Kamera kommt über die Dateiauswahl des Systems, nicht über `getUserMedia`.
- Cloudflare leitet `/index.html` auf `/` um. Der Service Worker legt darum `./` in den Cache, nicht `index.html` (8.4).
- Alle Pfade im Spiel sind relativ. Das Spiel läuft also auch unter einem Unterpfad.
- Bis zum 22.12.2026 lief das Spiel auf GitHub Pages (`https://byoernn.github.io/bildpuzzelei/`). Daten dort zieht das Spiel nicht mit um: Eine neue Herkunft beginnt mit leerem Speicher.
- Nach dem Umzug zeigte GitHub Pages kurz eine Weiterleitung. Ein Ersatz-`sw.js` löschte dabei den alten Cache früherer Besucher. Am 22.12.2026 hat der Inhaber GitHub Pages abgeschaltet. Workflow und Weiterleitung sind entfernt.
- Der Service Worker cacht alle Assets und Startmotive beim ersten Start. Neue Versionen lädt er im Hintergrund und aktiviert sie beim nächsten Start. Details in 8.4.

## 8. Querschnittliche Konzepte

### 8.1 Datenschutz

- Das Spiel sendet nie Bilddaten. Es gibt keine Anfrage außer an den eigenen Host: für die Assets und, nur bei eingeschalteter Diagnose, an `/api/v1/diag` (spiel.md, 6.8).
- Das Neu-Kodieren entfernt EXIF-Daten mit GPS-Ort, Gerät und Zeit.
- Keine Cookies, keine Analytics.
- Der Datenschutzhinweis unter Info sagt: Bilder und Puzzle liegen nur in diesem Browser. „Daten löschen“ entfernt alles.

### 8.2 Ab 13

- Kein Austausch zwischen Personen, also kein Risiko durch fremde Inhalte.
- Eigene Bilder sieht nur die Person selbst.
- Startmotive sind USK 0.

### 8.3 Sprachen

Alle Texte stehen in `de.js` und `en.js`. Das sind JavaScript-Module, weil JSON-Importe noch nicht in allen Ziel-Browsern laufen. Die Sprache folgt dem Browser und ist unter Info wählbar. Titel der Startmotive stehen in `quellen.json` in beiden Sprachen.

### 8.4 Offline

Das Spiel ist eine PWA. Nach dem ersten Start läuft alles ohne Netz: Startmotive, eigene Bilder, Speichern.

- `sw.js` liegt neben `index.html`. Sein Geltungsbereich ist also das ganze Spiel, auch unter einem Unterpfad.
- `tools/sw-build.mjs` schreibt beim Build die Vorab-Liste in `sw.js`: `./` (die Startseite), `manifest.webmanifest`, alles unter `src/` und `public/`. Das Labor gehört nicht dazu.
- Die Cache-Version ist eine Prüfsumme über `sw.js` und alle Dateien der Vorab-Liste. Jede Änderung einer Datei ändert also `sw.js`. Der Browser installiert dann die neue Version.
- Beim Installieren lädt der Service Worker alle Dateien mit `cache: 'reload'`. So mischt er keine alten Dateien aus dem HTTP-Cache mit neuen.
- Er übernimmt eine Version nur, wenn jede Datei zu ihrem Fingerabdruck passt (gekürzte SHA-256-Prüfsumme, `HASHES` in `sw.js`, geschrieben von `tools/sw-build.mjs`). Kurz nach einem Deploy liefert Cloudflare einzelne Dateien noch in der alten Fassung. Dann bleibt die bisherige Version, und der Browser versucht es später neu. Regel: `truegames-core/docs/versionen.md`.
- Die neue Version wartet, bis kein Fenster des Spiels mehr offen ist (kein `skipWaiting`). So laufen nie alte und neue Module gemischt. Danach löscht sie die alten Caches.
- Anfragen beantwortet er zuerst aus dem Cache, sonst aus dem Netz. Jeder Seitenaufruf bekommt die Startseite `./`, auch mit `?test`.
- Auf `localhost` registriert das Spiel den Service Worker nur mit `?sw`. Sonst zeigt der Cache beim Entwickeln alte Dateien.
- `manifest.webmanifest` mit Icons in `public/icons/` macht das Spiel installierbar (`display: standalone`, `orientation: any`).

### 8.5 Fehler und zwei Fenster

- Zwei Fenster mit demselben Puzzle: Vor jedem Schreiben setzt ein Fenster eine neue Marke in `localStorage` (`bp.v1.marke.<id>`, `src/store/db.js`). Steht dort eine fremde Marke, schreibt das Fenster nicht mehr. Es lädt den neueren Stand und sagt es. Prüfung: `test/e2e/fenster.mjs`.
- Schnelles Schließen: Jede Schreib-Transaktion ruft sofort `commit()` auf. Sonst bricht der Browser sie ab, wenn die Seite gleich danach schließt.

- Bild nicht lesbar: Hinweis mit Grund („Format nicht unterstützt“, „Bild zu klein“).
- Speicher voll (`QuotaExceededError`): Hinweis, „Meine Bilder“ öffnen.
- Fehler beim Zeichnen: Das nächste Bild ist schon bestellt, die Zwischenebenen fallen weg, der Fehler geht an die Diagnose. Das Spiel läuft weiter.
- Worker-Fehler beim Schneiden: neuer Versuch auf der Seite, in Paketen.

### 8.6 Barrierefreiheit und Touch

Siehe [spiel.md](spiel.md), Kapitel 6.

## 9. Architekturentscheidungen

| Nr. | Datum | Entscheidung | Begründung | Verworfen |
| --- | --- | --- | --- | --- |
| B1 | 22.12.2026 | Kein Online-Teil in Version 1 | Bilder bleiben auf dem Gerät; gemeinsames Puzzeln bräuchte Upload und mehr Datenschutz | Kern mit Plugin |
| B2 | 22.12.2026 | Kantennetz, jede Kante bekommt ihr Profil einmal | Nachbarn passen immer exakt | Teile einzeln aus Schablonen |
| B3 | 22.12.2026 | Canvas 2D mit vorgerenderten Teilen | Schnell genug für 1000 Teile, einfach | SVG (zu langsam bei vielen beschnittenen Bildern), WebGL (mehr Aufwand, Kontextverlust auf schwachen Geräten) |
| B4 | 22.12.2026 | Nur Parameter speichern, Teile neu schneiden | Klein, schnell gespeichert, kein Bildmüll | Teile als Bilder speichern |
| B5 | 22.12.2026 | Deterministischer Generator ohne transzendente Funktionen | Gleiche Teile auf jedem Gerät, Voraussetzung für spätere geteilte Puzzle | `Math.random`, `Math.sin` |
| B6 | 22.12.2026 | Gruppe = gemeinsame Transformation, Einrasten = gleiche Transformation | Einfache und robuste Einrast-Prüfung | Prüfung je Teilpaar mit Kantenabstand |
| B7 | 22.12.2026 | Startmotive nur eigene Fotos, CC0 oder Public Domain mit Quellenliste | Saubere Lizenz | Unsplash, Pexels, Pixabay |
| B8 | 22.12.2026 | Bildauswahl in der App über Photo Picker und `TakePicture` | Keine Berechtigung nötig, Datensicherheit bleibt gleich | `READ_MEDIA_IMAGES`, eigene Galerie |
| B9 | 22.12.2026 | Die schwere Vorlage heißt „Knifflig“ | Ein Wort, eine Bedeutung; Entscheidung des Inhabers | „Schwer“ |
| B10 | 22.12.2026 | Version 1 hat nur das Muster Klassisch; weitere Muster als Module | Erst ein Muster richtig, dann erweitern; Entscheidung des Inhabers | Vier Muster in Version 1 |
| B11 | 22.12.2026 | Jedes neue Puzzle zieht einen zufälligen Startwert | Dasselbe Bild wird jedes Mal anders geschnitten; Entscheidung des Inhabers | Startwert aus dem Bild |
| B12 | 22.12.2026 | Teilezahlen wie gekaufte Puzzle: 12, 24, 49, 100, 200, 300, 500, 1000 | Vertraute Größen; Entscheidung des Inhabers | Stufen mit Namen |
| B13 | 22.12.2026 | Drehen nur per Tippen | Einfach; Entscheidung des Inhabers | Drehen mit zwei Fingern |
| B14 | 22.12.2026 | Kamera über die Dateiauswahl des Systems | Keine Kamera-Berechtigung im Spiel nötig | `getUserMedia` |
| B15 | 22.12.2026 | Hosting auf GitHub Pages. Abgelöst durch B16 | Das Spiel braucht keinen Server; Cloudflare nur für Spiele mit Server. Entscheidung des Inhabers | Cloudflare Workers mit statischen Assets |
| B18 | 23.12.2026 | 1500 Teile nur auf Tablet und Desktop (kurze Bildschirmseite ab 600 CSS-px) | Messung auf dem Handy des Inhabers: 1000 Teile in 0,9 s, Verschieben 59 fps. Auf dem Handy sind 1500 Teile zu klein zum Greifen. Freigabe des Inhabers | 1500 überall; 2000 Teile |
| B19 | 23.12.2026 | Ein neuer Tisch beginnt bei jeder Teilezahl mit allen Teilen in der Ablage | Verstreute Teile zwangen zum Herauszoomen: 24 Teile waren auf dem Handy nur 30 px groß, jetzt 62 px | Teile nur über und unter dem Rahmen verteilen (je nach Bildformat weiter zu klein) |
| B17 | 22.12.2026 | Gemeinsame Diagnose aus truegames-core 0.6.0; Worker-Route `/api/v1/diag` mit Service Binding an `truegames-diag`; Kern als Kopie in `src/vendor/` und `worker/vendor/`, Route mit `handleDiag()` | Gleicher Baustein in allen Spielen; Kopie statt npm-Paket, damit Workers Builds ohne Zugriff auf GitHub baut. Freigabe des Inhabers | Eigene Diagnose; Kern als npm-Abhängigkeit |
| B16 | 22.12.2026 | Hosting als Cloudflare Worker mit statischen Dateien, `bildpuzzelei.byoernn.workers.dev` | Eigene Herkunft je Spiel: Unter `byoernn.github.io` überschreiben sich die Spiele `truegames.progress`. Der Katalog verlangt eine eigene Subdomain. Entscheidung des Inhabers für alle Spiele | GitHub Pages mit eigener Domain (keine Domain vorhanden) |

## 10. Qualitätsanforderungen

| Szenario | Erwartung | Prüfung |
| --- | --- | --- |
| Gleicher Startwert auf Android-Chrome und iPhone-Safari | Gleiche Prüfsumme des Netzes | Determinismus-Test (spiel.md, 10) |
| Zweimal „Neues Puzzle“ mit demselben Bild | Verschiedene Schnitte | E2E |
| 500 Teile auf einem gängigen Gerät (spiel.md, 4.4) | Schneiden unter 2 s, Ziehen 60 fps | Messseite im Labor |
| 500 Teile auf einem schwachen Gerät | Schneiden unter 5 s, Ziehen ≥ 30 fps | Messseite im Labor |
| Foto mit 48 Megapixeln aus der Kamera | Kein Absturz, Bild verkleinert auf 2048 px | E2E mit Testbild |
| Spiel ohne Netz nach erstem Besuch | Start und neues Puzzle mit Startmotiv | E2E offline |
| Netzwerk beim Puzzeln mit eigenem Bild | Keine Anfrage mit Bilddaten, keine fremden Hosts | Playwright-Netzwerkprüfung |
| 1000 Zufalls-Startwerte je Muster | Keine Selbstüberschneidung, keine Lücke | Generator-Tests |

Alle Tests: [spiel.md](spiel.md), Kapitel 10.

## 11. Risiken und technische Schulden

| Risiko | Gegenmaßnahme |
| --- | --- |
| Die TrueGames-App kann keine Datei wählen | Änderung in `truegames-android` (spiel.md, 2.4); bis dahin Hinweis im Spiel, Startmotive gehen immer |
| Sehr große Fotos sprengen den Speicher beim Dekodieren | `createImageBitmap` mit `resizeWidth` im Worker; Fallback über `<img>` mit Verkleinern in Stufen |
| HEIC lässt sich nicht dekodieren | Hinweis an die Person; iOS wandelt bei der Auswahl meist selbst in JPEG |
| Nasen schneiden sich bei Voronoi und Waben | Prüfung und Wiederholung (spiel.md, 3.7), Tests mit 1000 Startwerten |
| Unterschiede zwischen JavaScript-Engines im Generator | Nur exakt gerundete Rechenarten; Prüfsummen-Test in Chromium und WebKit |
| Browser löscht IndexedDB bei Platzmangel | `navigator.storage.persist()`; Hinweis unter Info |
| Zu viele Teile auf kleinem Bildschirm | Untergrenze 40 px im Bild, Zoom beim Anheben, Warnung ab 700 Teilen auf schwachen Geräten |
| Lizenz eines Startmotivs falsch | Quellenliste mit Abrufdatum, Test auf erlaubte Lizenzen, im Zweifel eigenes Foto |

## 12. Glossar

Allgemeine Begriffe stehen im Glossar von `truegames-core`. Begriffe des Spiels:

| Begriff | Bedeutung |
| --- | --- |
| Bild | Die Grafik, aus der ein Puzzle entsteht: Startmotiv oder eigenes Bild |
| Motiv des Tages | Das Startmotiv, das die Startseite an einem Tag groß zeigt |
| Startmotiv | Ein mitgeliefertes Bild mit Eintrag in der Quellenliste |
| Eigenes Bild | Ein Bild aus Galerie, Kamera oder Zwischenablage, nur auf dem Gerät |
| Puzzle | Bild, Ausschnitt, Muster, Teilezahl, Zusätze, Startwert und Stand zusammen |
| Teil | Eine Fläche des Kantennetzes mit ihrem Stück des Bildes |
| Ausschnitt | Rechteck im Bild, das zum Puzzle wird; Standard ist das ganze Bild |
| Teilezahl | Zahl der Teile; die echte Zahl kann von der gewählten leicht abweichen. Auswahl: 12, 24, 49, 100, 200, 300, 500, 1000 oder eigene Zahl |
| Linse | Runder, vergrößerter Ausschnitt des Tischs beim Ziehen kleiner Teile |
| Teile am Platz | Teile, die im Rahmen fest liegen |
| Muster-Modul | Modul in `src/cut/patterns/`, das ein Muster erzeugt |
| Kantennetz | Knoten, Kanten und Teile, die der Generator erzeugt |
| Knoten | Punkt, an dem sich Kanten treffen |
| Kante | Verbindung zweier Knoten; trennt zwei Teile oder ein Teil vom Rand |
| Profil | Form einer Kante als Bézier-Segmente in Kantenkoordinaten |
| Nase | Ausbuchtung eines Profils; das Gegenstück im Nachbarteil ist das Loch |
| Loch | Einbuchtung, in die die Nase des Nachbarteils passt |
| Muster | Art des Schnitts. Version 1: Klassisch. Später: Wellig, Unregelmäßig, Waben |
| Zusatz | Option, die das Puzzle schwerer macht: Drehen, Rand verborgen, Gleichförmig |
| Knifflig | Vorlage: Klassisch mit allen drei Zusätzen |
| Generator | Reines Modul, das aus Parametern das Kantennetz erzeugt |
| Generator-Version (`gen`) | Nummer, die sich bei jeder Änderung der Schnitte erhöht |
| Startwert | Zahl, aus der aller Zufall eines Puzzles folgt |
| Strom | Folge von Zufallszahlen für einen Zweck, aus Startwert und Name |
| Gruppe | Verbundene Teile mit gemeinsamer Transformation |
| Transformation | Drehung und Verschiebung einer Gruppe auf dem Tisch |
| Einrasten | Zwei Gruppen verschmelzen, weil sie benachbart sind und fast dieselbe Transformation haben |
| Tisch | Die Fläche, auf der man puzzelt |
| Tischhintergrund | Material und Farbe des Tisches: Filz, Holz oder Hell; gilt pro Gerät |
| Kachel | Nahtloses, gerechnetes Stück Oberfläche, das sich auf Tisch, Rahmen und Ablage wiederholt |
| Rahmen | Umriss der Puzzlefläche auf dem Tisch; Ziel für Gruppen ohne Drehung |
| Ablage | Leiste mit losen Teilen, filterbar nach Rand und Innen |
| Schale | Eines von drei freien Fächern der Ablage für eigene Sortierung |
| Randteil | Teil mit mindestens einer Kante am Rand |
| Vorschaubild | Kleines Bild des ganzen Motivs zur Orientierung |
| Labor | Entwicklungsseite zum Ansehen der Schnitte |
| Tipp | Hilfe, die ein loses Teil und seinen Platz im Rahmen kurz leuchten lässt |
| Diagnose | Freiwilliges Erfassen technischer Einträge zur Fehlersuche; standardmäßig aus (truegames-core, `docs/diagnose.md`) |
| Ebene beim Verschieben | Vorgezeichneter Tisch, größer als der Bildschirm; beim Verschieben der Ansicht kopiert jedes Bild nur einen Ausschnitt (spiel.md, 4.4) |
| Messseite | Seite `#/messen`, die die Leistungsziele (spiel.md, 4.4) auf dem eigenen Gerät misst und an die Diagnose sendet |
| Lauf-ID | Zufällige Kennung eines Diagnoselaufs aus 10 Zeichen; steht im Band und ist die Referenz für die Auswertung |
| Wahl | Die Gruppe, die man mit der Tastatur gewählt hat; sie hat einen gestrichelten Umriss |
| Sperre | Einstellung, mit der ein Finger die Ansicht nicht verschiebt; Schloss in der Leiste |
| Bereich | Feld eines Rasters über dem Bild (2 × 2 bis 4 × 4); gewählt filtert er Ablage und Tipp |
| Lichtlinie | Helle Linie auf der neuen Fuge im Kontaktmoment des Einrastens |
| Zweiter Schatten | Weicher, versetzter Schatten unter einer angehobenen Gruppe; zusätzlich zum vorgerenderten Schatten jedes Teils |
| Ton | Kurzes Geräusch, das das Spiel mit Web Audio selbst erzeugt; abschaltbar |
| Erfolg | Ziel wie „Löse ein Puzzle mit 100 Teilen“; die TrueGames-App zeigt es über `truegames.progress` an |
| Herkunft (Origin) | Schema, Host und Port einer Adresse; der Browser trennt Speicher und Service Worker nach Herkunft |
| Vorab-Liste | Dateien, die der Service Worker beim ersten Start in den Cache legt |
