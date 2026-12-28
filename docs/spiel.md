# Bildpuzzelei – Spielbeschreibung

Stand: 22.12.2026 · Status: abgenommen (M0) · Schreibregeln: [schreibregeln.md](schreibregeln.md)

Bildpuzzelei ist ein offline spielbares Web-Spiel. Es zerschneidet ein beliebiges Bild in Puzzleteile: ein Startmotiv, ein Foto aus der Galerie, einen Screenshot oder ein Kamerabild. Das Bild bleibt auf dem Gerät. Das Herzstück ist der Generator, der das Bild schneidet (Kapitel 3). Die Architektur steht in [architektur.md](architektur.md).

Quellen: Ideen-Dokument „TrueGames Spielideen“ (B. Bildpuzzle, F. Wer was braucht), `truegames-core/docs/architektur.md`, `truegames-catalog/CONTRIBUTING.md`, `truegames-android` (Stand Commit `d06ee5c`), Vorbild `kaesekaestchen/docs/spiel.md`.

## 1. Überblick

| Punkt | Festlegung |
| --- | --- |
| Genre | Puzzle mit eigenem Bild, eine Person |
| Plattform | Web-Spiel (PWA), läuft im Browser und in der TrueGames-App |
| Ausrichtung | beliebig, das Layout passt sich an |
| Online | nein. Kein Server außer dem Host der statischen Dateien |
| Konto | keins |
| Bilder | bleiben auf dem Gerät, kein Upload |
| Werbung, Käufe, Demo, Tracking | keine |
| Alter | ab 13 (TrueGames), Startmotive USK 0 |
| Sprachen | Deutsch und Englisch ab Version 1. Sprache aus den Browsereinstellungen, wählbar unter Info. Englisch in amerikanischer Schreibweise. Prüfung: `test/e2e/sprache.mjs` |

### Name

Der Name ist **Bildpuzzelei** (Entscheidung des Inhabers vom 22.12.2026). Eine Websuche am 22.12.2026 fand keine App und keine Marke mit diesem Namen. Vor dem Katalog-Eintrag prüft der Inhaber das DPMA-Markenregister und Google Play noch einmal (prüfen).

### Umfang von Version 1

- Version 1 hat genau ein Muster: Klassisch. Weitere Muster kommen später als eigene Module dazu (3.9).
- Jedes neue Puzzle bekommt einen neuen, zufälligen Startwert. Dasselbe Bild wird darum jedes Mal anders geschnitten. Der Startwert dient nur dazu, ein gespeichertes Puzzle beim Fortsetzen genau gleich neu zu schneiden.

## 2. Bilder

### 2.1 Bildquellen

| Quelle | So kommt das Bild ins Spiel |
| --- | --- |
| Startmotiv | Auswahl aus den mitgelieferten Motiven (Kapitel 8) |
| Galerie | `<input type="file" accept="image/*">`. Android zeigt dazu die Fotoauswahl. Screenshots liegen dort auch |
| Kamera | zweiter Knopf mit `<input type="file" accept="image/*" capture="environment">` |
| Einfügen (Desktop) | `Strg+V` mit einem Bild in der Zwischenablage. Vorschlag |
| Ziehen (Desktop) | Bilddatei auf das Fenster ziehen. Vorschlag |

Ein Screenshot aus dem Spiel heraus ist nicht möglich. Man macht ihn mit dem Handy und wählt ihn dann aus der Galerie.

**So funktioniert die Kamera:** Das Spiel steuert die Kamera nicht selbst. Es nutzt kein `getUserMedia` und fragt nie nach einer Kamera-Berechtigung. Der Knopf „Kamera“ öffnet die normale Kamera-App des Handys. Man macht das Foto dort, und das Foto kommt wie ein Bild aus der Galerie ins Spiel. Auf dem Desktop öffnet derselbe Knopf die normale Dateiauswahl.

### 2.2 Bild vorbereiten

1. Das Spiel liest die Datei im Web Worker mit `createImageBitmap`. Die EXIF-Drehung gilt (`imageOrientation: 'from-image'`). Ohne `OffscreenCanvas` im Worker läuft alles auf der Seite.
2. Das Spiel verkleinert das Bild in Halbierungsschritten, sodass die lange Seite höchstens 2048 px hat. Auf Geräten mit `navigator.deviceMemory` ≤ 2 sind es höchstens 1600 px.
3. Das Spiel kodiert das Bild neu als WebP (Qualität 0,9). Fallback ist JPEG. Dabei fallen alle Metadaten weg, auch GPS-Daten.
4. Das Spiel erzeugt ein Vorschaubild mit 256 px langer Seite.
5. Das Spiel speichert beides in IndexedDB (Kapitel 7).

Unterstützt sind alle Formate, die der Browser dekodiert: JPEG, PNG, WebP, GIF (erstes Bild), meist auch AVIF. HEIC dekodieren Android-Browser meist nicht (prüfen). Dann erscheint ein Hinweis mit der Bitte, das Bild als JPEG zu speichern.

Mindestgröße: 300 px an der kurzen Seite. Kleinere Bilder lehnt das Spiel mit einem Hinweis ab.

### 2.3 Ausschnitt

Vor dem Schneiden wählt man den Ausschnitt: den Teil des Bildes, der zum Puzzle wird. Das ist Teil von Version 1 (Entscheidung vom 22.12.2026).

- Der Bildschirm Einstellen zeigt über dem Bild ein Rechteck mit vier Eckgriffen. Standard ist das ganze Bild.
- Ziehen an einem Griff ändert die Größe. Ziehen in der Mitte verschiebt das Rechteck. Zwei Finger zoomen das Bild darunter nicht, damit die Geste eindeutig bleibt.
- Knöpfe für das Seitenverhältnis: frei, 1:1, 4:3, 3:4, 16:9, 9:16. Beim Wechsel bleibt die Mitte gleich, und das Rechteck wird so groß wie möglich.
- Der Ausschnitt muss mindestens 300 px an der kurzen Seite haben. Kleiner lassen die Griffe ihn nicht werden.
- Die echte Teilezahl (3.3) rechnet mit dem Ausschnitt. Sie ändert sich beim Ziehen sofort.
- Das Spiel speichert den Ausschnitt als `{ x, y, w, h }` in Bildpixeln beim Puzzle. Das Bild selbst bleibt unverändert. So kann man dasselbe Bild mit anderem Ausschnitt noch einmal puzzeln.
- Der Generator bekommt nur Breite und Höhe des Ausschnitts. Der Schneider bekommt nur den Ausschnitt als Bild (`createImageBitmap(blob, x, y, w, h)`).
- Während des Ziehens zeigt die Vorschau keine Schnittlinien. Beim Loslassen schneidet das Spiel neu und zeigt sie wieder.
- „Frei“ setzt den Ausschnitt auf das ganze Bild zurück.
- Auch Startmotive kann man zuschneiden.

### 2.4 Bildauswahl in der TrueGames-App

Stand 22.12.2026: Die Änderung ist im Repo `truegames-android` auf dem Branch `claude/bildauswahl` umgesetzt und hat eine grüne CI. Sie ist noch nicht in `main` und noch nicht im Play Store. Bis dahin beantwortet die veröffentlichte App jede Dateiauswahl mit `null`. Ein Tipp auf „Aus Galerie“ tut in dieser App also nichts. Im normalen Browser funktioniert die Auswahl.

Umgesetzte Änderung in `truegames-android`:

1. `onShowFileChooser` nimmt die Anfrage an, wenn `acceptTypes` nur `image/*` oder konkrete Bildtypen enthält. Andere Typen beantwortet sie weiter mit `null`.
2. Für die Galerie startet die App den Android-Photo-Picker über `ActivityResultContracts.PickVisualMedia(ImageOnly)`. Er braucht keine Berechtigung. Auf Geräten ohne eigenen Photo Picker liefert Google Play einen Ersatz bis zurück zu Android 4.4.
3. Wenn `FileChooserParams.isCaptureEnabled` gilt, startet die App `ActivityResultContracts.TakePicture` mit einer Ziel-URI in `cacheDir`. Dafür braucht die App einen `FileProvider`. Die App deklariert die Berechtigung `CAMERA` nicht, darum braucht `ACTION_IMAGE_CAPTURE` keine.
4. Die App gibt die URI genau einmal an `ValueCallback` zurück. Bei Abbruch gibt sie `null` zurück. Wenn die Activity neu entsteht und der Callback verloren ist, bricht die Auswahl ab.
5. Die App erlaubt höchstens eine Datei (`mode` `OPEN`, nicht `OPEN_MULTIPLE`).
6. `allowContentAccess = false` bleibt. Die WebView liest die URI aus dem Callback über den ContentResolver (prüfen, ob das mit `allowContentAccess = false` geht).
7. Die Datensicherheits-Angaben im Play Store ändern sich nicht. Das Bild verlässt das Gerät nicht, und die App erhebt keine Daten. Die Berechtigung `READ_MEDIA_IMAGES` ist nicht nötig.
8. Tests: Auswahl, Abbruch, Kamera, Drehen des Geräts während der Auswahl, Spiel ohne Bildwunsch (Callback bleibt unberührt).

Bis die App das kann, zeigt das Spiel in der App einen Hinweis: „Eigene Bilder gehen im Browser. Startmotive gehen überall.“ Das Spiel erkennt die fehlende Auswahl daran, dass nach dem Tipp 2 s lang kein `change`- und kein `cancel`-Ereignis kommt und das Fenster den Fokus behält (Vorschlag, prüfen).

## 3. Der Schneide-Generator

Der Generator ist ein reines Modul ohne DOM (`src/cut/`). Er bekommt die Bildgröße, das Muster, die Teilezahl, die Zusätze und einen Startwert. Er liefert ein Kantennetz mit allen Teilen. Er läuft gleich in Node, im Browser und im Web Worker.

### 3.1 Grundidee: das Kantennetz

1. Der Generator legt Knoten auf das Bild. Knoten sind Punkte, an denen sich Kanten treffen.
2. Je zwei Knoten verbindet eine Kante. Jede Kante trennt genau zwei Teile, oder ein Teil vom Rand.
3. Jede Kante bekommt genau einmal ein Profil. Das Profil ist die Form der Kante zwischen ihren Knoten.
4. Ein Teil ist eine Fläche des Netzes. Sein Umriss ist die Folge seiner Kanten. Eine Kante, die das Teil in Gegenrichtung durchläuft, wird umgekehrt.
5. Weil beide Nachbarn dasselbe Profil nutzen, passen Nase und Loch immer exakt. Es gibt keine Lücken und keine Überlappung.

```js
// Ergebnis des Generators (vereinfacht)
{
  gen: 1,                         // Generator-Version
  w: 2048, h: 1536,               // Bildgröße in px
  frame: { x: 0, y: 0, w: 2048, h: 1536 }, // Puzzlefläche im Bild
  nodes: Float64Array,            // x0, y0, x1, y1, ...
  edges: [{ a, b, left, right, profile }], // left/right: Teil-Index oder -1 für Rand
  pieces: [{ edges: [+3, -7, +12, +4], cx, cy, border }], // Vorzeichen = Richtung
  rotStep: 90                     // 90 bei Raster und Voronoi, 60 bei Waben
}
```

`profile` ist eine Liste kubischer Bézier-Segmente in Kantenkoordinaten. `u` läuft entlang der Kante von 0 bis 1, `v` steht senkrecht darauf. Der Generator rechnet das Profil in Bildkoordinaten um: `p = a + u·(b − a) + v·n`, mit `n` als um 90° gedrehtem Vektor `b − a`. So skaliert und dreht sich das Profil mit der Kante.

### 3.2 Zufall mit Startwert

- Jedes Puzzle hat einen Startwert (32 Bit). Gleiche Eingaben und gleicher Startwert ergeben auf jedem Gerät dieselben Teile.
- Zufallszahlen kommen aus einem kleinen PRNG (`sfc32`). Der Startwert wird mit einer Hash-Funktion zu vier Zuständen verteilt.
- Jeder Zweck hat einen eigenen Strom: `knoten`, `kanten`, `lage`, `drehung`. Der Strom entsteht aus Startwert und Name. So ändert eine neue Startlage nicht die Schnitte.
- Kanten ziehen ihre Zahlen in fester Reihenfolge, nach Kanten-Index. Ein Wiederholversuch (3.7) zieht aus demselben Strom weiter.
- Der Generator nutzt nur `+`, `−`, `×`, `÷` und `Math.sqrt`. Diese Operationen rundet jede JavaScript-Engine gleich (IEEE 754). `Math.sin`, `Math.cos`, `Math.exp` und `Math.pow` sind im Generator verboten, weil ihre Genauigkeit nicht festgelegt ist. Winkel von 60° und 90° kommen aus festen Konstanten.
- Jede Änderung am Generator, die andere Teile ergibt, erhöht `gen`. Alte Versionen bleiben im Code, damit gespeicherte Puzzle gleich bleiben. Ein Test prüft feste Prüfsummen je Version (Kapitel 10).

### 3.3 Teilezahl auf das Raster abbilden

Die Person wählt eine Teilezahl oder eine eigene Zahl `N`. Der Generator sucht Spalten `c` und Zeilen `r`, sodass `c·r` nah an `N` liegt und die Teile fast quadratisch sind.

Die Teilezahlen folgen den gängigen Größen gekaufter Puzzle. Händler-Listen von Ravensburger zeigen am 22.12.2026 diese Größen: 12, 24 (2 × 12), 49, 100, 200, 300, 500, 1000 und 1500 Teile. Dabei sind 12 bis 300 Teile Kinderpuzzle, 500 Teile gibt es ab 12 Jahren, 1000 und 1500 Teile sind Erwachsenenpuzzle. Quellen: [alternate.de, Ravensburger Puzzle](https://www.alternate.de/Spielzeug/Ravensburger/Puzzle), [kaufland.de, Erwachsenenpuzzle 1000 Teile](https://www.kaufland.de/product/554498681/). Die Seite ravensburger.de war aus der Arbeitsumgebung nicht erreichbar (prüfen).

| Teilezahl | Gruppe in der Auswahl |
| --- | --- |
| 12, 24, 49 | Zum Reinkommen |
| 100, 200, 300 | Für zwischendurch |
| 500, 1000 | Wie ein großes Puzzle |
| 1500 | Nur Tablet und Desktop |
| Eigene Zahl | 4 bis 1000, auf Tablet und Desktop bis 1500 |

Die Auswahl zeigt die Zahlen als Knöpfe. Wörter wie „Leicht“ oder „Schwer“ gibt es für die Teilezahl nicht. Mehr als 1000 Teile sind auf dem Handy zu klein zum Greifen. Nach den Leistungsmessungen in M5 hat der Inhaber am 23.12.2026 1500 Teile für Tablet und Desktop freigegeben (B18). 2000 Teile gibt es nicht.

- Tablet und Desktop: Die kurze Bildschirmseite misst mindestens 600 CSS-px (`deviceMaxPieces()` in `src/cut/layout.js`). Sonst gilt das Gerät als Handy.
- Auf dem Handy erscheint der Knopf 1500 nicht, und die eigene Zahl endet bei 1000.
- Öffnet jemand ein Puzzle mit 1500 Teilen später auf dem Handy, lädt es trotzdem. Die Grenze gilt nur beim Anlegen.
- Die Untergrenze von 40 px je Teil bleibt. Ein Bild braucht darum mindestens etwa 1950 × 1300 px für 1500 Teile. Kleinere Bilder bieten weniger an.
- Bereiche (6.5b): ab 1001 Teilen ein Raster aus 5 × 5.

**Raster:**

1. Für jedes `c` von 2 bis `N` prüft der Generator drei Werte für `r`: `⌊N/c⌋`, `⌈N/c⌉` und `round(c·H/W)`. Es gilt `r ≥ 2`.
2. Seitenverhältnis eines Teils: `q = (W/c) / (H/r)`. Erlaubt ist `0,8 ≤ q ≤ 1,25`.
3. Kosten: `|ln q| + 3·|ln(c·r/N)|`. Die kleinsten Kosten gewinnen. Bei Gleichstand gewinnt die Lösung mit `c·r` näher an `N`. Der Code vergleicht dafür das gleichwertige Produkt `Q·K³` mit `Q = max(q, 1/q)` und `K = max(c·r/N, N/(c·r))`, ohne Logarithmus (3.2).
4. Das Spiel zeigt die echte Zahl an: „Du bekommst 99 Teile (11 × 9).“ Auch gekaufte Puzzle haben selten genau die Zahl auf der Schachtel im Raster.

Geprüfte Beispiele (Wegwerf-Prototyp vom 22.12.2026):

| Bild | 12 | 24 | 49 | 100 | 200 | 300 | 500 | 1000 | 1500 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2048 × 1536 (4:3) | 4×3 = 12 | 6×4 = 24 | 8×6 = 48 | 11×9 = 99 | 17×12 = 204 | 20×15 = 300 | 26×19 = 494 | 37×27 = 999 | 44×34 = 1496 |
| 1536 × 2048 (3:4) | 3×4 = 12 | 4×6 = 24 | 6×8 = 48 | 9×11 = 99 | 12×17 = 204 | 15×20 = 300 | 19×26 = 494 | 27×37 = 999 | 34×44 = 1496 |
| 2048 × 1152 (16:9) | 5×3 = 15 | 6×4 = 24 | 10×5 = 50 | 14×7 = 98 | 18×11 = 198 | 23×13 = 299 | 30×17 = 510 | 42×24 = 1008 | 51×28 = 1428 |
| 2048 × 2048 (1:1) | 3×3 = 9 | 5×5 = 25 | 7×7 = 49 | 10×10 = 100 | 14×14 = 196 | 17×17 = 289 | 22×23 = 506 | 31×32 = 992 | 39×39 = 1521 |
| 2048 × 945 (Screenshot quer) | 5×2 = 10 | 8×3 = 24 | 10×5 = 50 | 14×7 = 98 | 20×10 = 200 | 25×12 = 300 | 33×15 = 495 | 47×21 = 987 | 51×23 = 1173 |

Später, mit weiteren Mustern:

- **Waben:** Sechsecke mit Spitze oben. Fläche eines Sechsecks: `0,866·w²`, mit `w` als Breite. Daraus folgt `w = √(W·H / (0,866·N))`, `c = round(W/w)`, `r = round(H / (0,75·h))` mit `h = 2w/√3`. Beispiel 2048 × 1536: 24 → 5×5, 100 → 11×9, 300 → 19×16, 500 → 24×21, 1000 → 34×29.

- **Unregelmäßig:** Der Generator setzt genau `N` Saatpunkte (3.5). Es gibt kein Raster.

**Untergrenze:** Ein Teil muss mindestens 40 px Kantenlänge im Bild haben. Sonst senkt das Spiel `N` und sagt das an. Beispiel: Ein Bild mit 600 × 400 px erlaubt höchstens 150 Teile.

### 3.4 Knoten

| Muster | Knoten |
| --- | --- |
| Klassisch | Raster `(c+1) × (r+1)`. Innere Knoten verschiebt der Generator um bis zu ±8 % der Teilgröße in x und y. Randknoten bewegen sich nur entlang des Randes, Ecken gar nicht |
| Wellig | wie Klassisch, aber bis zu ±12 % |
| Waben | Ecken der Sechsecke, ±5 %. Der Bildrand schneidet die äußeren Sechsecke. Randstücke unter 35 % der Sechseckfläche verschmelzen mit ihrem inneren Nachbarn |
| Unregelmäßig | Ecken der Voronoi-Zellen (3.5) |
| Gleichförmig (Zusatz) | Raster ohne Verschiebung |

### 3.5 Unregelmäßig nach Voronoi

1. Der Generator bestimmt `c × r` wie in 3.3 und setzt in jede Zelle einen Saatpunkt mit Zufallsversatz bis ±35 % der Zellgröße. Fehlen Punkte zu `N`, kommen sie zufällig dazu; überzählige fallen zufällig weg.
2. Er berechnet die Voronoi-Zellen über die Delaunay-Triangulierung und schneidet sie am Bildrechteck ab.
3. Zwei Runden Lloyd-Relaxation: Jeder Saatpunkt wandert in den Schwerpunkt seiner Zelle. Danach sind die Teile ähnlich groß, aber alle verschieden.
4. Kanten kürzer als 15 % der mittleren Kantenlänge fallen weg. Ihre zwei Knoten verschmelzen zu ihrem Mittelpunkt. Kein Teil darf dadurch weniger als 3 Kanten haben.
5. Kanten mit mindestens 50 % der mittleren Kantenlänge bekommen eine Nase. Kürzere Kanten bekommen das Profil Wellig mit kleiner Höhe.
6. Die Größe der Nase richtet sich nach `min(L, 0,6·d)`. Dabei ist `L` die Kantenlänge und `d` der mittlere Teildurchmesser. Sonst würden lange Kanten riesige Nasen bekommen.

Die Delaunay-Triangulierung rechnet eine kleine Bibliothek (Vorschlag: `d3-delaunay`, ISC-Lizenz), die im Spiel liegt. Die Bibliothek nutzt nur Grundrechenarten (prüfen). Sonst baut das Spiel eine eigene Bowyer-Watson-Triangulierung.

### 3.6 Kantenprofile

Alle Profile beginnen bei `(0, 0)` und enden bei `(1, 0)`. Das Vorzeichen `s` ist +1 oder −1 und legt fest, auf welche Seite die Nase zeigt. Bei `s = +1` hat das linke Teil die Nase und das rechte Teil das Loch.

**Gerade:** Am Bildrand, wenn der Zusatz „Rand verborgen“ aus ist.

**Klassisch:** drei kubische Bézier-Segmente mit 10 Punkten. Parameter pro Kante:

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `s` | +1 oder −1, je 50 % | Seite der Nase |
| `c` | 0,45 bis 0,55 | Lage der Nase entlang der Kante |
| `t` | 0,09 bis 0,115 | Größe der Nase |
| `ja`, `je` | −0,04 bis 0,04 | Wellen der Schultern links und rechts |
| `jc` | −0,02 bis 0,02 | Höhe der Nase |
| `jd` | −0,02 bis 0,02 | Schiefe des Halses |

| Punkt | `u` | `v` (mal `s`) |
| --- | --- | --- |
| P0 | 0 | 0 |
| P1 | 0,2 | `ja` |
| P2 | `c + jd` | `−t + jc` |
| P3 | `c − t` | `t + jc` |
| P4 | `c − 2,2t` | `3,2t + jc` |
| P5 | `c + 2,2t` | `3,2t + jc` |
| P6 | `c + t` | `t + jc` |
| P7 | `c − jd` | `−t + jc` |
| P8 | 0,8 | `je` |
| P9 | 1 | 0 |

Segmente: `P0 P1 P2 P3`, `P3 P4 P5 P6`, `P6 P7 P8 P9`. Der Hals ist schmaler als der Kopf. So hält ein eingerastetes Teil auch optisch. Ein Wegwerf-Prototyp mit Startwert 42 hat die Form am 22.12.2026 bestätigt. Die Zahlen bleiben bis M1 justierbar.

**Wellig:** ein Segment `P0 (u 1/3, v a1) (u 2/3, v a2) P3`, mit `a1`, `a2` zufällig in ±0,06 bis ±0,14. Ein Drittel der Kanten bekommt eine Doppelwelle aus zwei Segmenten. Wellig hat keine Nasen. Teile halten nur durch die Form der Kanten zusammen.

**Waben:** wie Klassisch, aber `t` von 0,12 bis 0,14, weil Sechseckkanten kürzer sind.

**Gleichförmig (Zusatz):** wie Klassisch mit festen Werten `c = 0,5`, `t = 0,1`, alle `j` = 0. Die Seiten der Nasen folgen einem festen Muster: Waagrechte Kanten zeigen nach unten, senkrechte nach rechts. So sehen fast alle inneren Teile gleich aus. Nur das Bild hilft beim Zuordnen.

### 3.7 Prüfung und Wiederholung

Der Generator prüft jede Kante, sobald sie ihr Profil hat:

1. Er zerlegt die Kante in einen Linienzug, 12 Punkte pro Bézier-Segment.
2. Er prüft den Linienzug auf Schnitt mit allen schon fertigen Kanten in der Nähe. Ein Raster-Index über das Bild findet die Nachbarn schnell.
3. Er prüft den Abstand: Jeder Punkt der Kante muss mindestens `0,1·d` von fremden Kanten entfernt sein. So bleibt jede Nase im Nachbarteil. Ausnahme: In einem Kreis mit Radius `0,24·d` um die beiden Knoten treffen sich Kanten gewollt. Dort zählt nur der echte Schnitt.
4. Wenn eine Prüfung scheitert, zieht der Generator neue Parameter. Nach 4 Versuchen verkleinert er `t` jeweils um 25 %. Nach 8 Versuchen bekommt die Kante eine flache Welle ohne Nase (Profil Wellig mit kleiner Höhe, im Modul Klassisch enthalten). Im Muster Klassisch ist das sehr selten, weil die Knoten nur wenig verschoben sind. Messung vom 22.12.2026: 200 Puzzle mit 300 Teilen, 0,2 % der Kanten brauchen einen zweiten Versuch, keine flache Welle.

Alle Wiederholungen ziehen aus demselben Strom. Das Ergebnis bleibt darum deterministisch.

### 3.8 Rand

| Zusatz „Rand verborgen“ | Verhalten |
| --- | --- |
| aus (Standard) | Kanten am Bildrand sind gerade. Randteile erkennt man an der geraden Kante. Die Ablage kann nach Randteilen filtern |
| an | Die Puzzlefläche ist um `m = 0,4 ×` Teilgröße kleiner als das Bild, auf allen Seiten. Randkanten bekommen ein Profil wie innere Kanten. Nasen nach außen zeigen Bildinhalt aus dem Rand `m`. Es gibt keine geraden Kanten und keinen Randfilter |

### 3.9 Muster und Zusätze

Ein Puzzle hat genau ein Muster und beliebig viele Zusätze. Version 1 hat nur das Muster Klassisch (Entscheidung vom 22.12.2026). Die Zusätze gelten schon in Version 1.

| Muster | Beschreibung | Version |
| --- | --- | --- |
| Klassisch | Raster, Nasen und Löcher, leicht verschobene Knoten | 1 |
| Wellig | Raster ohne Nasen, geschwungene Kanten | später |
| Unregelmäßig | Voronoi, jedes Teil mit anderer Form, Nasen auf langen Kanten | später |
| Waben | Sechsecke mit Nasen, Drehung in 60°-Schritten | später |
| Scherben, Spirale, zwei Nasen pro Kante | Ideen | später |

| Zusatz | Wirkung | Standard |
| --- | --- | --- |
| Drehen | Teile liegen in zufälliger Drehung in 90°-Schritten. Tippen dreht | aus |
| Rand verborgen | 3.8 | aus |
| Gleichförmig | 3.6 | aus |

„Knifflig“ ist eine Vorlage: Klassisch mit allen drei Zusätzen. Die Person kann jede Kombination auch selbst wählen.

### 3.10 Muster als Module

Jedes Muster ist ein eigenes Modul in `src/cut/patterns/`. Ein neues Muster braucht keine Änderung am Rest des Spiels.

```js
// src/cut/patterns/klassisch.js
export default {
  id: 'klassisch',
  rotStep: 90,                          // erlaubte Drehschritte in Grad
  extras: ['drehen', 'randVerborgen', 'gleichfoermig'],
  layout(w, h, n),                      // → Raster oder Saatpunkte, echte Teilezahl
  nodes(layout, rng),                   // → Knoten
  topology(layout, nodes),              // → Kanten mit linkem und rechtem Teil
  profile(edge, rng, opts),             // → Bézier-Segmente der Kante
}
```

- Der gemeinsame Teil des Generators übernimmt PRNG, Ströme, Prüfung und Wiederholung (3.7), Rand (3.8) und die Ausgabe des Kantennetzes.
- Jedes Muster hat eine eigene Generator-Version. Ein neues Muster ändert keine Prüfsumme eines alten.
- Jedes Muster muss alle Generator-Tests bestehen (Kapitel 10), bevor es in die Auswahl kommt.
- Die Beschreibungen von Wellig, Unregelmäßig und Waben in 3.3 bis 3.6 sind der Plan für diese Module.

### 3.11 Zufall bei jedem Puzzle

- „Neues Puzzle“ zieht den Startwert mit `crypto.getRandomValues`. Dasselbe Bild mit derselben Teilezahl ergibt darum jedes Mal andere Schnitte.
- Zufällig sind: Verschiebung der Knoten, Seite jeder Nase, Lage, Größe und Schiefe jeder Nase, Wellen der Schultern, Startlage in der Ablage und Startdrehung.
- „Würfeln“ auf dem Bildschirm Einstellen zieht einen neuen Startwert und zeigt die neuen Schnitte sofort.
- Nur beim Fortsetzen nutzt das Spiel den gespeicherten Startwert. So sehen die Teile nach dem Neuladen genau gleich aus.

## 4. Darstellung und Leistung

### 4.1 Teile vorbereiten

1. Ein Web Worker bekommt Bild und Kantennetz.
2. Für jedes Teil baut er einen `Path2D` aus seinen Kanten.
3. Er legt ein `OffscreenCanvas` in der Größe des Teils an. Die Größe umfasst die Nasen, 3 px Rand für den Schatten und den Prägerand.
4. Er zeichnet das Bild auf eine Form, die 1 px über den Umriss reicht. So überlappen sich Nachbarn an der Fuge. Ohne Überlappung scheinen Tisch und Schatten als dunkle Striche durch (Test `test/e2e/fugen.mjs`).
5. Er zeichnet den Prägerand: oben links hell, unten rechts dunkel, je 1,5 px, innerhalb des Teils. Der Schatten ist ein weicher Rand in 3 px, einmal vorgerendert. Er liegt unter dem Bild.
6. Er macht daraus eine `ImageBitmap` und überträgt sie ohne Kopie an die Seite.
7. Er erzeugt eine Trefferzone: die Alpha-Maske in Viertelauflösung als `Uint8Array`.

Eine Fortschrittsanzeige zeigt „Schneide Teile … 140 / 300“. Ohne `OffscreenCanvas` im Worker läuft Schritt 2 bis 7 auf der Seite, in Paketen von 20 Teilen pro Frame.

Die Teile werden nicht gespeichert. Beim Fortsetzen schneidet das Spiel sie aus Bild und Startwert neu.

### 4.2 Auflösung und Speicher

- Die Teile entstehen in Arbeitsauflösung: `min(1, 2,5 × lange Bildschirmseite × min(dpr, 2) / lange Bildseite)` mal der Bildgröße. Mehr braucht man nur beim starken Zoom.
- Speicherbedarf: Bildfläche × 1,9 (Begrenzungsrahmen mit Nasen) × 4 Byte. Bei 2048 × 1536 px sind das etwa 24 MB.
- Bei `navigator.deviceMemory` ≤ 2 gilt 1600 px als Höchstgröße. Ab 700 Teilen warnt das Spiel auf diesen Geräten: „Viele Teile, das kann ruckeln.“
- Vorschlag: Bei Zoom unter 50 % zeichnet das Spiel eine halb so große Fassung jedes Teils. Das kostet 25 % mehr Speicher.

### 4.3 Zeichnen

- Eine einzige `<canvas>` für den Tisch, Größe CSS-Fläche × `min(dpr, 2)`.
- Das Spiel zeichnet nur nach einer Änderung, nicht in jedem Frame.
- Beim Ziehen zeichnet es alle ruhenden Teile einmal in eine Hintergrund-Ebene. Jeder Frame kopiert dann die Ebene und zeichnet nur die gezogene Gruppe darüber.
- Kein `shadowBlur` zur Laufzeit. Schatten sind vorgerendert. Das angehobene Teil bekommt nur einen versetzten zweiten Schatten.
- Zweiter Schatten (`Drawer.shadowOf`, `drawLiftShadow`): eine weiche schwarze Silhouette je Teil. Sie entsteht beim ersten Anheben in niedriger Auflösung (höchstens 24 px Breite) und bleibt danach im Speicher. Versatz 6 px nach rechts und 10 px nach unten am Bildschirm, auch bei gedrehten Gruppen, Deckkraft 0,32.
- Bei Gruppen zeichnet der Zeichner den Schatten nur für Randteile. Der Schatten innerer Teile läge ganz unter der Gruppe. Messung (Chromium, Handy-Profil, 300 Teile in einer Gruppe): erstes Anheben 24 ms statt 430 ms, danach 2 ms je Bild.
- Teile außerhalb des sichtbaren Bereichs zeichnet das Spiel nicht.
- Die Reihenfolge beim Zeichnen ist eine Liste von Gruppen. Die zuletzt bewegte Gruppe liegt oben.

### 4.4 Leistungsziele

Das Spiel muss auf gängigen Geräten gut laufen (Entscheidung vom 22.12.2026). Referenz „gängig“: ein Android-Mittelklasse-Handy, etwa 3 Jahre alt, mit 4 GB RAM (zum Beispiel Samsung Galaxy A-Serie), und ein iPhone mit aktuellem iOS. Ältere Geräte mit 2 GB RAM sind „schwach“: Dort muss das Spiel laufen, darf aber langsamer sein.

| Messung | Ziel schwach | Ziel gängig |
| --- | --- | --- |
| Schneiden 100 Teile | unter 1,5 s | unter 0,5 s |
| Schneiden 500 Teile | unter 5 s | unter 2 s |
| Ziehen bei 500 Teilen | mindestens 30 fps | 60 fps |
| Speicher der Seite | unter 200 MB | unter 300 MB |
| Start ohne Netz bis Startbildschirm | unter 2 s | unter 1 s |

Erste Messung im Labor (22.12.2026, Headless-Chromium auf einem Server, kein Referenzgerät): Netz und Schneiden in eigene Leinwände dauern bei 504 Teilen 70 + 92 ms, bei 1014 Teilen 153 + 152 ms. Messungen auf Referenzgeräten folgen in M5.

**Messseite** `#/messen` (nur über die Adresse, `src/ui/messen.js`). Freigabe: Auftrag „Leistung auf echten Geräten messen“ vom 22.12.2026.

- Ein Knopf startet die Messung. Sie dauert etwa eine Minute und nutzt das erste Startmotiv, nie ein eigenes Bild.
- Schneiden: 100, 500 und 1000 Teile mit dem Worker wie im Spiel, Zeit bis zum fertig geschnittenen Puzzle.
- Tisch: 500 Teile, alle rund um den Rahmen auf dem Tisch (schlimmster Fall). Je 4 s Verschieben der Ansicht und Ziehen eines Teils. Gemessen werden Bilder pro Sekunde, die langsamsten 5 % und die mittlere Zeichenzeit.
- Speicher: Bitmaps und Masken der 500 Teile, dazu der JS-Speicher, wo der Browser ihn meldet (Chrome). Den ganzen Speicher der Seite kann eine Webseite nicht messen. Die Bitmaps sind der größte Teil.
- Start: Die Seite lädt sich einmal neu und misst die Zeit bis zur fertigen Startseite. Mit Service Worker kommt alles aus dem Cache, wie beim Start ohne Netz.
- Die Seite zeigt Werte und Ziele. Der Knopf schaltet die Diagnose ein. Die Werte gehen als Messwerte `bench.*` an die Diagnose, dazu ein Eintrag `bench.device` mit Kernen, RAM-Klasse, Bildschirm und Pixeldichte. Der Browsertyp steht im Eintrag `diag.start` des Kerns.

| Gerät | Datum | Schneiden 100 / 500 / 1000 | Verschieben fps (5 %) | Ziehen fps (5 %) | Bitmaps 500 | Start | Lauf-ID |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Labor, Headless-Chromium, Pixel-7-Profil | 22.12.2026 | 372 / 731 / 1231 ms | 60 (60) | 60 (60) | 24 MB | 192 ms | – |
| Android-Handy des Inhabers, 8 Kerne, 8 GB, 432 × 960 bei Pixeldichte 2,5, Browser Ecosia (Chrome 158) | 23.12.2026 | 248 / 405 / 792 ms | **44 (30)** | 59 (60) | 24 MB | 423 ms | 7FXQ5PE5XF |
| dasselbe Handy, Version 0.9.3 mit Ebene beim Verschieben | 23.12.2026 | 196 / 443 / 884 ms | 59 (60) | 59 (60) | 24 MB | 332 ms | YAD5W8QQ3N |

Ergebnis 23.12.2026: Alle Ziele erfüllt außer „Verschieben bei 500 Teilen“ auf dem Handy (44 statt 60 fps). Die Zeichenzeit im Skript ist mit 2,8 ms klein. Die Zeit geht also beim Rastern der 500 Teile auf der Grafikeinheit verloren. Ziehen ist flüssig, weil der Tisch dabei als fertige Ebene vorliegt.

Maßnahme 23.12.2026 (Freigabe des Inhabers): Beim Verschieben der Ansicht zeichnet das Spiel den Tisch einmal als Ebene mit 30 % Rand auf jeder Seite. Jedes Bild kopiert nur den passenden Ausschnitt, darüber Ablage, Tipp und Wahl. Neu gezeichnet wird, wenn der Rand nicht mehr reicht, beim Zoomen und nach dem Loslassen. Test `test/e2e/verschieben.mjs` vergleicht das Bild mit vollem Zeichnen.

Nachmessung 23.12.2026 (Version 0.9.3): Verschieben 59 fps, langsamste 5 % bei 60 fps, Zeichenzeit 0,6 ms. Damit erfüllt das Handy des Inhabers alle Ziele für „gängig“. Offen: Messung auf einem schwachen Gerät und auf einem iPhone.

### 4.5 Material und Licht

- Tisch, Rahmen und Ablage haben gerechnete Oberflächen ohne Bilddateien (`src/render/texture.js`): Filz mit kurzen Fasern, Holz mit gewellter Maserung. Die Kacheln sind nahtlos, 512 px groß und durch einen festen Startwert immer gleich.
- Die Zeichnung haftet am Tisch und wächst beim Zoomen mit, in Stufen von Faktor 2. Steht der Zoom, liegt die Kachel fertig in passender Größe vor. Skalieren in jedem Bild kostete beim Verschieben von 500 Teilen rund 8 Bilder pro Sekunde (52 statt 60, Messseite im Container, 24.12.2026).
- Das Licht kommt von oben, der Rand ist dunkler. Es steht fest am Bildschirm und liegt unter den Teilen. Farben des Bildes ändern sich dadurch nicht.
- Der Rahmen ist eine Holzleiste von 6 px mit Schatten auf dem Tisch. Innen wirkt die Fläche durch einen Schatten oben und links vertieft.
- Farben: Filz ist ein warmes Moosgrün, Holz ein mittleres Braun, Hell ein Leinenton. Ablage, Rahmen und Knöpfe sind in allen drei Fassungen aus dem Braun der Startseite.

## 5. Zusammensetzen

### 5.1 Gruppen

- Jedes Teil gehört zu genau einer Gruppe. Am Anfang ist jedes Teil eine eigene Gruppe.
- Eine Gruppe hat eine Transformation: Drehung `θ` und Verschiebung `t`. Ein Punkt `p` in Puzzlekoordinaten liegt auf dem Tisch bei `Rθ·p + t`.
- Alle Teile einer Gruppe teilen dieselbe Transformation. Die Gruppe bewegt und dreht sich darum als Ganzes.
- Der Rahmen (5.3) ist die Gruppe mit `θ = 0` und `t = (0, 0)`.

### 5.2 Einrasten

Zwei Gruppen A und B rasten ein, wenn alle Bedingungen gelten:

1. Ein Teil aus A ist im Kantennetz Nachbar eines Teils aus B.
2. `θA = θB`.
3. `|tA − tB| < τ`.

Die Toleranz `τ` ist `max(0,15 × Teilgröße, 12 CSS-px / Zoom)`, höchstens `0,3 × Teilgröße`.

Die Bedingungen sind einfach, weil die Gruppentransformation die Abweichung direkt zeigt. Zwei Teile liegen genau dann richtig zueinander, wenn ihre Gruppen dieselbe Transformation haben.

Ablauf beim Loslassen:

1. Das Spiel sucht Nachbargruppen der gezogenen Gruppe über einen Raster-Index.
2. Es prüft die Bedingungen und nimmt die Gruppe mit der kleinsten Abweichung.
3. Die kleinere Gruppe übernimmt die Transformation der größeren. Die Teile wechseln in die größere Gruppe (Union-Find).
4. Das Spiel prüft noch einmal alle Nachbarn der neuen Gruppe, damit Ketten in einem Zug einrasten.
5. Rückmeldung: Das Teil gleitet in 100 ms an seinen Platz. Im Kontaktmoment kommen eine Lichtlinie (380 ms), 10 ms Vibration und ein leises Klicken (6.7, Ton abschaltbar). Die Lichtlinie liegt nur auf der neuen Fuge. Im Rahmen gehören die Randkanten des Teils dazu. Ein inneres Teil ohne Nachbarn leuchtet am ganzen Umriss. Der Stand gilt sofort, nur das Bild gleitet nach. Bei reduzierter Bewegung entfällt das Gleiten (`src/table/seam.js`).

### 5.3 Rahmen

- Auf dem Tisch liegt der Rahmen: der Umriss der Puzzlefläche als dünne Linie.
- Gruppen mit `θ = 0` rasten im Rahmen ein, wenn `|t| < τ`. Sie liegen dann fest und lassen sich nicht mehr verschieben.
- Option „Bild im Rahmen“: Das Bild liegt mit 15 % Deckkraft im Rahmen. Standard aus, bei höchstens 49 Teilen an.
- Option „Rahmen“ aus: Es gibt kein Ziel auf dem Tisch. Das Puzzle ist fertig, wenn alle Teile eine Gruppe bilden.

### 5.4 Drehen

- Nur mit dem Zusatz Drehen. Startdrehung je Teil aus dem Strom `drehung`.
- Tippen auf ein Teil dreht seine Gruppe um +90° um den Tipp-Punkt. Animation 120 ms mit Abbremsen am Ende. Die neue Lage gilt sofort, die Animation ist nur Darstellung (`Drawer.spin`). Mit `prefers-reduced-motion` springt das Teil ohne Animation. Das ist die einzige Art zu drehen (Entscheidung vom 22.12.2026).
- Tippen auf ein Teil in der Ablage dreht es dort.
- Als Tippen gilt: höchstens 250 ms Berührung und höchstens 8 CSS-px Bewegung.
- Gruppen im Rahmen drehen sich nicht.

### 5.5 Fertig

Das Puzzle ist fertig, wenn alle Teile eine Gruppe bilden. Steht diese Gruppe nicht im Rahmen, dreht und schiebt das Spiel sie in 400 ms hinein. Dann steht rund 2 s nur das fertige Bild: Leiste, Anzeige und Ablage verschwinden, die Fugen blenden in 700 ms aus, ein Lichtstreifen läuft über das Bild. Tippen überspringt die Pause. Das Puzzle zählt schon zu Beginn der Pause als gelöst. Danach erscheint das Ergebnis: Zeit, Teilezahl, Muster, Knöpfe „Nochmal, neu geschnitten“ und „Neues Puzzle“.

## 6. Bildschirme und Bedienung

### 6.1 Bildschirme

Der Verlauf verhält sich wie in einer App (`createNavigation()` aus `truegames-core`, Kern, Kapitel 8.12). Er enthält die Startseite, den aktuellen Bildschirm und offene Fenster über dem Tisch (Menü, Ergebnis, großes Bild). „Zurück“ nimmt das oberste weg: zuerst das Fenster, dann den Bildschirm, von der Startseite aus dem Spiel. Ein Wechsel zwischen Bildschirmen ersetzt den Eintrag. Bei einem direkten Aufruf liegt die Startseite darunter.

Das Spiel ist eine Seite mit Hash-Routen.

| Bildschirm | Route | Inhalt |
| --- | --- | --- |
| Start | `#/` | Motiv des Tages groß mit Schnittlinien und einem schwebenden Teil, Knopf „Puzzeln“ · Weiterpuzzeln: bis 4 offene Puzzle als Karten mit Fortschritt · Sammlungen je Thema als Reihe zum Wischen · Meine Puzzle · Info |
| Bild wählen | `#/bild` | Reiter Startmotive (Kacheln nach Thema) und Meine Bilder; Knöpfe „Aus Galerie“ und „Kamera“ |
| Einstellen | `#/neu` | Bild mit Vorschau der Schnitte als Linien; Teilezahl (Knöpfe, eigene Zahl, echte Zahl); Muster (erscheint erst ab dem zweiten Muster); Zusätze und Vorlage Knifflig; „Würfeln“ für neue Schnitte; „Los“. Diese zwei Knöpfe stehen fest am unteren Rand und sind immer sichtbar |
| Tisch | `#/puzzle/ID` | Rahmen, Teile, Ablage; Leiste mit Vorschaubild, Filter Rand und Innen, Aufräumen, Zoom auf alles, Menü mit Bild im Rahmen und Tischhintergrund (Filz, Holz, Hell); unauffällige Anzeige von Zeit und Teilen am Platz (6.6) |
| Ergebnis | über dem Tisch | Zeit, Teile, Knöpfe |
| Meine Puzzle | `#/puzzle` | laufende und fertige Puzzle mit Vorschaubild und Fortschritt in Prozent; Löschen |
| Meine Bilder | `#/bilder` | eigene Bilder, belegter Speicher, Löschen |
| Info | `#/info` | Sprache, Ton, Vibration, Hinweis zur Altersfreigabe, Datenschutz, Quellen der Startmotive, Lizenzen, Daten löschen |

### 6.1a Gestaltung

Vergleich mit verbreiteten Puzzle-Apps (22.12.2026): Beliebt sind große Bilder statt Listen, ein tägliches Motiv, eine Karte „Weiterpuzzeln“ mit Vorschau und Fortschritt, Sammlungen nach Thema und ein wählbarer Tischhintergrund. Häufige Klagen betreffen Werbung und Abstürze. Bildpuzzelei übernimmt die Muster, nicht das Aussehen einer bestimmten App:

- Warme Papierfläche, Akzent Terrakotta, abgerundete Überschriften (Systemschrift, keine Fremd-Schrift).
- Motiv des Tages: Tageszahl modulo Zahl der Startmotive. Startwert der Schnitte = Tageszahl. Das Teil schwebt per CSS, `prefers-reduced-motion` hält es an.
- Kein Element zählt herunter, lockt mit Belohnungen oder drängt zum Weiterspielen.

### 6.2 Tisch und Ablage

- Der Tisch ist eine große Fläche. Der Rahmen liegt in der Mitte.
- Die Ablage ist eine Leiste: im Hochformat unten, im Querformat rechts. Sie zeigt lose Teile in einer Reihe und scrollt. Nach einem Wischer rollt sie mit Schwung weiter und klingt ab (Zeitkonstante 325 ms). Antippen hält sie an. Bei reduzierter Bewegung entfällt der Schwung.
- Am Griff lässt sich die Ablage aufziehen: tippen oder ziehen. Offen zeigt sie 2 bis 4 Reihen und nimmt höchstens rund die Hälfte der Fläche ein. War der Rahmen vorher ganz zu sehen, passt sich die Ansicht neu ein. Der Griff liegt an der Kante zum Tisch.
- „Farbe“ in der offenen Ablage sortiert die Teile einmal nach ihrer mittleren Farbe: zuerst Grau, dann zwölf Farbfamilien, darin von dunkel nach hell (`src/table/color.js`).
- Die offene Ablage hat drei Schalen für eigene Sortierung. Ein Teil auf eine Schale ziehen legt es hinein. Antippen zeigt nur die Teile dieser Schale, das erste Feld zeigt alle Teile ohne Schale. Ein Teil verlässt seine Schale, sobald es auf den Tisch kommt. Zeigt der Tipp ein Teil aus einer Schale, wechselt die Ablage dorthin.
- Am Anfang liegen alle Teile in der Ablage, in zufälliger Reihenfolge aus dem Strom `lage`. Das gilt seit Version 0.9.8 für jede Teilezahl. Vorher lagen bis zu 50 Teile verstreut um den Rahmen. Solche Stände laden unverändert.
- Beim Start füllt der Rahmen die freie Fläche bis auf 2 % Rand je Seite. Ein Querbild füllt im Hochformat also die Breite. Bei 12 und 24 Teilen ist ein Teil auf einem Handy mindestens 44 px groß. Der Test `test/e2e/start.mjs` prüft das bei 390 × 844, 360 × 640 und 844 × 390.
- Filter: Alle, Rand, Innen. Der Filter gilt für die Ablage und für lose Einzelteile auf dem Tisch. Unpassende Teile auf dem Tisch zeichnet das Spiel blass (18 % Deckkraft). Man kann sie weiter greifen. Gruppen und Teile im Rahmen bleiben voll sichtbar. Rand und Innen fehlen bei „Rand verborgen“.
- Ein Teil aus der Ablage auf den Tisch ziehen legt es dort ab. Ein loses Teil auf die Ablage ziehen legt es zurück.
- „Aufräumen“ legt alle losen Teile vom Tisch zurück in die Ablage.
- Auf Geräten mit Systemleiste am unteren Rand (iPhone) rücken die Teile der Ablage um `safe-area-inset-bottom` nach oben. Die Fläche der Ablage reicht bis zum Rand.
- Alle Knöpfe der Leiste sind mindestens 44 px groß. Zeit und Teilezahl stehen auf dunklem Grund.

### 6.3 Gesten

| Geste | Wirkung |
| --- | --- |
| Ein Finger auf Teil, ziehen | Gruppe anheben (Größe 105 %, Schatten) und ziehen; Loslassen legt ab und prüft Einrasten |
| Tippen auf Teil | mit Zusatz Drehen: drehen. Sonst: Gruppe nach oben holen |
| Ein Finger auf leerem Tisch oder auf festem Teil | Tisch verschieben; nicht bei Sperre oder gewähltem Bereich (6.5b) |
| Zwei Finger | zoomen und verschieben |
| Doppeltipp auf leeren Tisch | Zoom auf alles |
| Ziehen an den Bildschirmrand | Tisch verschiebt sich automatisch, wenn der Finger 300 ms am Rand bleibt, mit 480 px pro Sekunde bei jeder Bildrate. Ein Teil aus der Ablage schiebt erst, wenn der Finger die Randzone (36 CSS-px) einmal verlassen hat. So verschiebt auch langsames Herausziehen den Tisch nicht |
| Ziehen in der Ablage | entlang der Ablage: scrollen; quer zum Tisch hin: Teil herausnehmen. Die Richtung der ersten 8 CSS-px entscheidet |
| Langes Drücken auf Vorschaubild | Bild groß zeigen, solange der Finger liegt |
| Wischen in der Ablage | Ablage scrollen, mit Schwung |
| Griff der Ablage antippen oder ziehen | Ablage öffnen oder schließen |
| Teil auf eine Schale ziehen | Teil in die Schale legen (nur bei offener Ablage) |

- Trefferprüfung über die Alpha-Maske, von oben nach unten. Trifft der Zeiger kein Teil, gilt das nächste Teil im Umkreis: 20 CSS-px für Finger und Stift, 12 CSS-px für die Maus. Geprüft werden zwei Ringe, erst mit halbem, dann mit vollem Radius (Rückmeldung des Inhabers vom 22.12.2026).
- Das Spiel ändert Zoom und Ausschnitt beim Greifen nicht von selbst. Ein früherer Vorschlag sah das bei kleinen Teilen vor. Er ist nach dem Einwand des Inhabers vom 25.12.2026 gestrichen: Der Platz, an den das Teil soll, würde sich verschieben.
- **Teil über dem Finger:** Beim Ziehen mit dem Finger steigt das Teil, bis seine Unterkante 22 CSS-px über dem Berührpunkt liegt. Die Anhebung wächst mit 0,5 px je px Weg des Fingers. So springt nichts, und kurze Korrekturen bleiben genau. Beim Loslassen liegt das Teil dort, wo es zu sehen war.
  - Für das Schieben am Bildschirmrand zählt die Lage des angehobenen Teils, nicht die des Fingers.
  - Zum unteren Rand des Tischs nimmt die Anhebung auf 0 ab. So bleibt jede Stelle erreichbar. Beim Ablegen in die Ablage gilt immer die Stelle des Fingers.
  - Ausgenommen sind Maus und Stift, Gruppen mit mehr als 12 Teilen und Gruppen, die mehr als 90 CSS-px steigen müssten. Dort verdeckt der Finger nichts oder nur einen kleinen Teil.
- Zoom von „alles sichtbar“ bis „ein Teil füllt ein Drittel des Bildschirms“.
- Pointer Events mit `touch-action: none`. So läuft es auch in der Android-WebView.
- Tisch, Zuschnitt und der Griff der Ablage beanspruchen Berührungen für sich (`src/ui/touch.js`). Sonst verschluckt der Browser den ersten Tipp auf einen Knopf direkt nach einem schnellen Wisch. Den Doppeltipp erkennt das Spiel bei Finger und Stift selbst: zwei Tipps in 350 ms, höchstens 30 CSS-px auseinander.
- Vorschlag: Mehrere Finger ziehen mehrere Gruppen gleichzeitig.

### 6.4 Tastatur und Barrierefreiheit

- Der Tisch ist ein Element im Tab-Ablauf (nach der Leiste). Er hat einen sichtbaren Fokusrahmen. Ein versteckter Hilfetext nennt die Tasten.
- Tab wählt lose Gruppen der Reihe nach: Zeilen von oben nach unten, darin von links nach rechts. Umschalt+Tab geht zurück. Nach der letzten Gruppe verlässt Tab den Tisch. Der Tisch hält den Fokus also nicht fest.
- Die gewählte Gruppe hat einen gestrichelten Umriss. Die Ansicht schwenkt, wenn sie nicht ganz sichtbar ist.
- Pfeiltasten heben die gewählte Gruppe an und verschieben sie um 24 px am Bildschirm, mit Umschalt um 4 px. Ohne Wahl schwenken die Pfeiltasten die Ansicht.
- R dreht die Gruppe um ihre Mitte (nur mit dem Zusatz Drehen). Enter legt ab und prüft das Einrasten. Nach dem Einrasten bleibt die neue Gruppe gewählt, außer sie liegt fest im Rahmen.
- 1, 2 und 3 legen das gewählte Einzelteil in die Schale mit dieser Nummer.
- Leertaste holt das erste Teil der Ablage (nach Filter) in die Mitte der Ansicht, wählt es und hebt es an.
- Escape legt ab und hebt die Wahl auf. Ein Klick oder Fingertipp beendet die Wahl ebenfalls. H gibt einen Tipp (6.5a).
- Eine Live-Region sagt an: „Eingerastet. 37 von 100 Teilen verbunden.“ Sie nennt auch die Wahl („Teil 3 von 17 gewählt.“) und das Holen aus der Ablage.
- Farbe ist nie das einzige Merkmal. Der Fortschritt steht auch als Zahl da.
- `prefers-reduced-motion` schaltet Animationen ab.
- Hinweis: Ein Puzzle braucht das Sehen. Ein Screenreader-Modus ist nicht geplant.

### 6.5 Hilfen

- Vorschaubild: kleines Bild in der Leiste.
- Tipp: siehe 6.5a.
- Nichts davon ist begrenzt oder kostet etwas.

### 6.5a Tipp

Der Tipp hilft, ohne das Puzzle zu lösen. Er zeigt ein passendes Teil und seinen Platz.

**Auslösen**

- Knopf mit Glühbirne in der Leiste, Taste `H`.
- Wenn der Spieler in den letzten 10 s ein Teil angefasst hat, gilt der Tipp für dieses Teil („Wo gehört es hin?“).
- Sonst wählt das Spiel ein Teil („Was passt als Nächstes?“).

**Teil wählen** (in dieser Reihenfolge)

1. Nur Teile, die zum aktiven Filter passen (Rand oder Innen).
2. Lose Teile, die an ein Teil im Rahmen grenzen. Bei leerem Rahmen: Randteile, zuerst Ecken.
3. Unter mehreren Kandidaten: das Teil, das am nächsten an der Mitte der Ansicht liegt. Teile auf dem Tisch vor Teilen in der Ablage.
4. Kein Kandidat aus 2: irgendein loses Teil.

Die Wahl ist eine reine Funktion `hint(table, filter, focus)` in `src/table/`. So lässt sie sich mit `node --test` prüfen.

**Zeigen** (2,5 s, mit `prefers-reduced-motion` ohne Pulsieren)

- Das Teil leuchtet. Liegt es in der Ablage, scrollt die Ablage zu ihm.
- Sein Platz im Rahmen zeigt den Umriss des Teils mit hellem Rand.
- Ist das Teil gedreht (Zusatz Drehen), zeigt ein kleiner Pfeil am Teil die Drehrichtung.
- Sind Teil oder Platz außerhalb der Ansicht, schwenkt die Ansicht sanft, bis beide sichtbar sind. Der Zoom ändert sich nur, wenn sonst nicht beide passen.
- Die Live-Region sagt den Platz an, zum Beispiel „Reihe 3, Spalte 5“.

**Zählen**

- `rec.tipps` zählt die Tipps eines Puzzles. Der Ergebnis-Dialog nennt sie („mit 3 Tipps“), nur wenn es mehr als 0 sind.
- Die Erfolge bleiben gleich (T3).

**Entscheidungen des Inhabers vom 22.12.2026** (alle wie vorgeschlagen)

- T1: Der Tipp zeigt nur. Er setzt kein Teil ein.
- T2: Tipps sind unbegrenzt, ohne Wartezeit.
- T3: Achter Erfolg `ohne_tipp` „Löse 100 Teile ohne Tipp“ (7.5). Puzzle aus der Zeit vor dem Tipp zählen als ohne Tipp.
- T4: Die Zahl der Tipps steht nur im Ergebnis, nicht in der Anzeige beim Puzzeln.

**Umsetzung**

- Auswahl: `src/table/hint.js` mit `hint()` und `placeOf()`, Tests in `test/hint.test.js`.
- Zeichnen: `Drawer.drawHint` zeichnet Umriss am Platz, Leuchten am Teil, Rahmen um das Feld in der Ablage und den Drehpfeil ↻. Das Leuchten pulsiert mit 1,2 Hz und blendet in den letzten 0,4 s aus.
- Ein Finger auf dem Tisch beendet das Schwenken. Ziehen beendet das Leuchten.
- E2E: `test/e2e/tipp.mjs`.

### 6.5b Sperre und Bereich

Rückmeldung des Inhabers vom 22.12.2026: Beim Ziehen von Teilen verschiebt man schnell aus Versehen die Ansicht. Das passiert, wenn der Finger ein Teil knapp verfehlt oder ein festes Teil im Rahmen trifft. Bei großen Puzzles will man sich außerdem auf einen Teil des Bildes konzentrieren.

**Sperre (Schloss in der Leiste):**

- Das Schloss schaltet die Sperre ein und aus. Die Einstellung gilt pro Gerät (`bp.v1.settings`, Feld `lock`).
- Mit Sperre verschiebt ein Finger nur lose Teile. Ein Finger auf leerem Tisch oder auf einem festen Teil tut nichts.
- Die Ansicht verschiebt man dann mit zwei Fingern, die auch zoomen. Pfeiltasten (6.4) und Mausrad wirken weiter.

**Bereich (Raster auf der großen Vorschau):**

- Ein Klick auf das Vorschaubild öffnet das Bild groß mit einem Raster. Die Rastergröße hängt von der Teilezahl ab: bis 100 Teile 2 × 2, bis 400 Teile 3 × 3, bis 1000 Teile 4 × 4, darüber 5 × 5 (`src/table/region.js`).
- Die Grenzen der Bereiche liegen auf Teilegrenzen. Ein Teil gehört zu dem Bereich, in dem sein Platz im Rahmen liegt.
- Tippen auf ein Feld wählt den Bereich. Die Ansicht schwenkt auf ihn, mit Platz rundherum. Der Rest des Rahmens wird dunkler, der Bereich hat einen gestrichelten Rand.
- Mit gewähltem Bereich verschiebt ein Finger die Ansicht nicht (wie bei der Sperre).
- Die Ablage zeigt nur Teile des Bereichs, zusammen mit dem Filter Rand/Innen. Lose Einzelteile anderer Bereiche auf dem Tisch treten zurück (18 % Deckkraft). „Aufräumen“ legt alle losen Einzelteile in die Ablage, sichtbar bleiben dort nur die des Bereichs.
- Der Tipp (6.5a) wählt zuerst ein Teil des Bereichs. Hat der Bereich kein loses Teil mehr, zeigt er ein anderes Teil und hebt den Bereich auf.
- Die Leiste zeigt den Bereich als Knopf „Bereich 5/9 ✕“ (auf schmalen Bildschirmen „5/9 ✕“). Er hebt den Bereich auf. Das geht auch mit „Ganzes Bild“ in der großen Vorschau.
- Der Bereich bleibt beim Speichern erhalten (im Feld `view` des Puzzles), ebenso offene Ablage und gewählte Schale.
- Der Bereich zählt nicht als Tipp. Er gilt wie der Filter Rand/Innen als erlaubte Hilfe. Der Erfolg „Löse 100 Teile ohne Tipp“ bleibt möglich (Entscheidung vom 22.12.2026).

### 6.5c Linse

Wunsch des Inhabers vom 25.12.2026: kleine Teile genau ablegen, ohne dass sich die Ansicht von selbst ändert.

- Beim Ziehen eines Teils, das am Bildschirm kleiner als 44 CSS-px ist, erscheint eine runde Linse mit 140 CSS-px Durchmesser. Sie zeigt das Teil und seine Umgebung vergrößert. Das Teil ist darin rund 62 CSS-px groß, die Vergrößerung ist höchstens vierfach.
- Zoom und Ausschnitt des Tischs bleiben gleich. Beim Loslassen verschwindet die Linse. Über der Ablage ist sie ausgeblendet.
- Die Linse steht über dem Teil. Oben am Bildschirm weicht sie im Bogen zur Seite aus. Sie verdeckt das gezogene Teil nicht (`src/render/lens.js`).
- Bei Gruppen zeigt sie das Teil, an dem der Finger die Gruppe gegriffen hat.
- Sie gilt für Finger, Stift und Maus. Für die Tastatur gibt es sie nicht.
- Der Knopf mit der Lupe in der Leiste schaltet sie ein und aus. Sie ist anfangs an. Die Einstellung gilt pro Gerät (`bp.v1.settings`, Feld `linse`).
- Mit `prefers-reduced-motion` erscheint sie ohne Einblenden und wechselt die Seite ohne Gleiten.

### 6.6 Anzeige beim Puzzeln

Am oberen Rand des Tisches steht eine kleine, halb durchsichtige Zeile, zum Beispiel `12:40 · 37 / 99`.

- **Zeit:** gespielte Zeit in Minuten und Sekunden, ab 1 Stunde mit Stunden. Die Zeit läuft nur, solange der Tisch sichtbar ist. Sie hält an, wenn das Spiel im Hintergrund ist oder das Menü offen ist.
- **Teile am Platz:** Zahl der Teile, die im Rahmen fest liegen, von der echten Teilezahl. Teile in Gruppen außerhalb des Rahmens zählen erst, wenn die Gruppe im Rahmen einrastet.
- Kleine Schrift (13 px), 60 % Deckkraft, keine Animation, kein Blinken. Die Zeile verdeckt nie Teile: Sie liegt über einem leeren Streifen des Tisches.
- Ein Tipp auf die Zeile blendet sie aus und wieder ein. Die Einstellung gilt pro Gerät.
- Schmale Handys (Hochformat, unter 440 CSS-px breit): Die Anzeige steht zweizeilig, Zeit über Teilen. So bleibt der Leiste mehr Breite.
- Die Leiste weicht der Anzeige aus: Ihre größte Breite hängt von der gemessenen Breite der Anzeige ab. Werden die Zahlen länger (ab 1 Stunde, ab 1000 Teilen), bricht die Leiste neu um. Anzeige und Knöpfe überdecken sich nie.
- Screenreader lesen die Werte: „Zeit 12:40, 37 von 99 Teilen am Platz. Antippen blendet die Anzeige aus.“ Ausgeblendet: „Anzeige von Zeit und Teilen ist ausgeblendet. Antippen blendet sie ein.“
- Test: `test/e2e/anzeige.mjs` (Zeit läuft, steht bei offenem Menü und im Hintergrund, Ausblenden gilt nach dem Neuladen, Format ab 1 Stunde).

### 6.7 Töne

Alle Töne entstehen im Browser mit Web Audio (`src/ui/sound.js`). Es gibt keine Audiodateien und keine Anfrage an einen Host.

| Ton | Wann | Klang |
| --- | --- | --- |
| `lift` | Ein Teil wird angehoben | sehr leises Rascheln, 35 ms |
| `turn` | Tippen dreht ein Teil | helles Ticken, 30 ms |
| `snap` | Teile rasten aneinander ein | Klick wie Karton auf Karton, 70 ms |
| `frame` | Teile liegen danach fest im Rahmen | tieferer, vollerer Klick, 100 ms |
| `done` | Puzzle fertig | kleiner Dur-Dreiklang C-E-G-C, 0,8 s |

- Der Ton ist an. „Ton“ unter Info und im Menü des Tisches schaltet ihn aus (`bp.v1.settings`, Feld `ton`).
- Browser erlauben Ton erst nach einer Geste. Das Spiel startet Web Audio darum beim ersten Berühren des Tisches.
- Im Hintergrund spielt das Spiel keinen Ton.
- Spitzenpegel zwischen 0,1 und 0,3 von 1. Der Test `test/e2e/ton.mjs` prüft, dass jeder Ton zwischen 0,05 und 0,5 liegt.
- Vibration (10 ms beim Einrasten) ist getrennt abschaltbar unter Info. Der Schalter erscheint nur, wenn das Gerät vibrieren kann.

### 6.8 Diagnose

Gemeinsamer Baustein aller TrueGames-Spiele (truegames-core 0.8.1, `docs/diagnose.md`). Freigabe des Inhabers vom 22.12.2026.

- Standardmäßig aus. Einschalten unter Info mit dem Schalter „Diagnose (zur Fehlersuche)“ oder mit `?diag=1` in der Adresse. Bei `?diag=1` fragt das Spiel einmal nach und entfernt den Parameter.
- Solange die Diagnose läuft, zeigt ein Band oben „Diagnose aktiv · Lauf-ID“ mit „Datei speichern“ und „Beenden“. Tisch und Seiten rücken darunter. Auf schmalen Bildschirmen kürzt sich nur der Text, nie die Lauf-ID.
- Nach 24 Stunden schaltet sich die Diagnose selbst aus. „Beenden“ löscht die Einträge im Browser.
- Versand alle 10 s und beim Verlassen der Seite an `/api/v1/diag` beim eigenen Worker. Ohne Netz bleiben die Einträge im Browser.
- In der TrueGames-App gehen die Einträge zusätzlich an `window.TrueGames`, wenn die App das Objekt anbietet. „Datei speichern“ übergibt sie dort an die App statt eines Downloads.

Einträge (zusätzlich zu denen des Kerns: JS-Fehler, `console.error` und `console.warn`, Ladezeiten):

| Ereignis | Inhalt |
| --- | --- |
| `puzzle.start` | Teilezahl, Muster, Zusätze, ob eigenes Bild oder Startmotiv. Kein Bild, kein Bildname, kein Motivname |
| `metric` `puzzle.build` | Dauer vom Laden bis zum fertig geschnittenen Puzzle in ms |
| `metric` `perf.draw`, `perf.draw.max` | Mittlere und längste Zeichenzeit je 5 s am Tisch, nur wenn gezeichnet wurde |
| `metric` `perf.longtask` | Lange Aufgaben ab 100 ms im Hauptthread, wo der Browser sie meldet |
| `puzzle.done` | Teilezahl, Zeit in s, Zahl der Tipps |
| `image.error` | Fehlercode beim Laden eines eigenen Bildes (`decode`, `small`) |

Das Spiel übergibt der Diagnose nie Bilder, Bilddaten, Namen von Startmotiven, Spielstände oder Eingaben.

### 6.9 Neue Version

- Das Spiel startet aus dem Cache des Service Workers. Eine neue Version lädt er im Hintergrund. Sie gilt erst, wenn alle Fenster des Spiels geschlossen waren.
- Info und Messseite zeigen die laufende Version. Sie fragen beim Öffnen einmal beim Server nach einer neuen Version.
- Wartet eine neue Version, zeigen beide „Eine neue Version ist bereit.“ und den Knopf „Neue Version laden“. Der Knopf aktiviert sie sofort und lädt die Seite neu.
- Ein laufendes Puzzle ist davon nicht betroffen: Der Spielstand liegt in IndexedDB, nicht im Cache.

### 6.10 Ergebnis

Erscheint nach dem Lösen (5.5) als kleine Karte, im Hochformat am unteren Rand, im Querformat rechts unten. Das fertige Bild rückt in den freien Platz daneben und bleibt ganz sichtbar. Mehrere neue Erfolge stehen in einer Zeile, die sich aufklappen lässt.

- Überschrift „Geschafft!“, darunter Teile und Zeit, bei Tipps „mit 3 Tipps“.
- Darunter die Art des Puzzles: Zusätze („Drehen · Rand verborgen“), bei allen dreien „Knifflig“. Das Muster steht erst dort, wenn es ein zweites Muster gibt (wie in der Auswahl).
- Neue Erfolge (7.5), nur beim ersten Lösen.
- „Nochmal, neu geschnitten“ (Hauptknopf, hat den Fokus): neues Puzzle mit Bild, Ausschnitt, Teilezahl und Zusätzen des alten, neuer Startwert. Ein Doppeltipp legt nur ein Puzzle an.
- „Neues Puzzle“ führt zur Bildauswahl.
- ✕ oben rechts („Schließen und Bild ansehen“) und Escape schließen die Karte. Beim Neuladen eines fertigen Puzzles erscheint sie wieder.
- Test: `test/e2e/ergebnis.mjs`.

## 7. Speichern

### 7.1 IndexedDB `bildpuzzelei`

| Store | Schlüssel | Inhalt |
| --- | --- | --- |
| `bilder` | `id` | Bild als Blob (WebP oder JPEG), Vorschaubild 256 px, Breite, Höhe, Herkunft (`motiv` oder `eigen`), Datum |
| `puzzle` | `id` | Bild-Id, Ausschnitt, Muster, Teilezahl, Zusätze, Startwert, `gen`, Stand, Zeit, Datum, fertig ja/nein |

Startmotive liegen nicht in IndexedDB, sondern im Cache des Service Workers. Ein Puzzle mit Startmotiv speichert nur die Motiv-Id.

### 7.2 Stand eines Puzzles

```js
{
  group: Uint16Array,     // Gruppe je Teil
  gx: Float32Array,       // je Gruppe: Verschiebung x (Puzzlekoordinaten)
  gy: Float32Array,       // je Gruppe: Verschiebung y
  rot: Uint8Array,        // je Gruppe: Drehung in Schritten (0..3 oder 0..5)
  tray: Uint16Array,      // Teile in der Ablage, in Reihenfolge
  schale: Uint8Array,     // je Teil: 0 ohne Schale, 1 bis 3; fehlt in Ständen bis Version 0.9.9
  order: Uint16Array,     // Zeichenreihenfolge der Gruppen
  view: { x, y, zoom },   // Ansicht
  ms: 734000              // gespielte Zeit
}
```

Bei 1000 Teilen sind das unter 20 KB. Das Spiel speichert 500 ms nach jedem Ablegen. Beim Ereignis `visibilitychange` mit `hidden` speichert es sofort, weil das System die Seite dann beenden kann. Bricht eine Transaktion ab (`onabort`, etwa bei vollem Speicher), gilt das Speichern als fehlgeschlagen.

### 7.3 Gerät (`localStorage`)

| Schlüssel | Inhalt |
| --- | --- |
| `bp.v1.settings` | Sprache, Ton (`ton`), Vibration (`vibrate`), letzte Teilezahl, letztes Muster, letzte Zusätze |
| `bp.v1.stats` | Zahlen und Zeitpunkte der Erfolge |
| `truegames.progress` | Fortschritt für die TrueGames-App (7.5) |

### 7.4 Speicherplatz

- Das Spiel ruft `navigator.storage.persist()` beim ersten eigenen Bild auf. So löscht der Browser die Daten nicht bei Platzmangel (wenn er zustimmt).
- „Meine Bilder“ zeigt den belegten Platz (`navigator.storage.estimate()`).
- Ein Bild löschen löscht auch seine Puzzle, nach einer Rückfrage.
- „Daten löschen“ unter Info löscht alles.

### 7.5 Fortschritt für die TrueGames-App (`truegames.progress` v1)

Das Spiel schreibt `localStorage['truegames.progress']` im Format v1, wie Käsekästchen (`kaesekaestchen/docs/spiel.md`, Kapitel 6). Es nutzt kein `xp` und kein `level`. Das Format beschreibt `truegames-catalog/docs/progress.md`, seit 22.12.2026 in `main`. Prüfen mit `npm run check-progress -- <datei>`. Das Format entspricht `ProgressFile.parse` in `truegames-android`.

Umsetzung in `src/store/progress.js`:

- Der eigene Speicher ist `localStorage['bp.v1.erfolge']`. `truegames.progress` ist nur eine Kopie für die App.
- Beim Start schreibt das Spiel die Datei, wenn sie fehlt. So zeigt die App alle Erfolge, gesperrte mit `unlockedAt: null`.
- Nur das erste Lösen eines Puzzles zählt. Das Puzzle bekommt dafür das Feld `gezaehlt`.
- Der Ergebnis-Dialog nennt neue Erfolge.
- „Daten löschen“ unter Info löscht auch beide Einträge.
- Am 22.12.2026 bestand eine erzeugte Datei die Prüfung mit `tools/check-progress.mjs` aus dem Katalog.

| Erfolg (`id`) | Deutsch | Englisch |
| --- | --- | --- |
| `erstes` | Löse dein erstes Puzzle | Solve your first puzzle |
| `teile_100` | Löse ein Puzzle mit 100 Teilen | Solve a 100-piece puzzle |
| `teile_300` | Löse ein Puzzle mit 300 Teilen | Solve a 300-piece puzzle |
| `teile_500` | Löse ein Puzzle mit 500 Teilen | Solve a 500-piece puzzle |
| `eigenes_bild` | Löse ein Puzzle aus eigenem Bild | Solve a puzzle from your own picture |
| `gedreht` | Löse 100 Teile mit Drehen | Solve 100 pieces with rotation |
| `knifflig` | Löse ein kniffliges Puzzle mit 100 Teilen | Solve a tricky 100-piece puzzle |
| `ohne_tipp` | Löse 100 Teile ohne Tipp | Solve 100 pieces without a hint |

Der Erfolg „Löse ein Puzzle in jedem Muster“ kommt erst mit dem zweiten Muster dazu. So zeigt Version 1 keinen unerreichbaren Erfolg.

„Teile 100“ zählt ab 95 echten Teilen, weil die Rasterabbildung leicht abweicht. Das gilt entsprechend für 300 und 500.

| Zahl (`stats`) | Bezeichnung de / en |
| --- | --- |
| `geloest` | Gelöste Puzzle / Puzzles solved |
| `groesstes` | Größtes Puzzle / Largest puzzle |
| `teile` | Teile gesamt / Pieces total |
| `eigene` | Eigene Bilder gelöst / Own pictures solved |

## 8. Startmotive und Lizenzen

### 8.1 Auswahl

- 18 Motive in 4 Themen: Landschaft, Tiere und Pflanzen, Städte und Dinge, Kunst.
- Jedes Motiv: WebP, lange Seite 2048 px, höchstens 400 KB. 18 Motive brauchen also höchstens 7,2 MB. Der Service Worker legt alle beim ersten Start in den Cache.
- Gute Puzzle-Motive haben viele Farben und Strukturen. Große einfarbige Flächen (Himmel, Schnee) nur in kleinem Anteil.
- Keine erkennbaren Personen, keine Marken und Logos, kein Text als Hauptinhalt. Inhalte USK 0.

Kandidaten: [motive-kandidaten.md](motive-kandidaten.md). Jede Lizenz muss vor der Aufnahme auf der Seite der Datei bestätigt sein.

### 8.2 Erlaubte Quellen

| Quelle | Erlaubt | Hinweis |
| --- | --- | --- |
| Eigene Fotos des Inhabers | ja | Bester Weg. Der Inhaber vergibt CC0 oder nennt sich als Urheber |
| Wikimedia Commons mit CC0 oder Public Domain | ja | Lizenz pro Datei prüfen, nicht pro Kategorie |
| Museen mit Open Access unter CC0 (zum Beispiel Rijksmuseum, Metropolitan Museum, Art Institute of Chicago, Statens Museum for Kunst) | ja | Für gemeinfreie Gemälde. Lizenz je Werk prüfen |
| Werke von US-Bundesbehörden (zum Beispiel NASA) | ja (prüfen) | Gemeinfrei in den USA; Hinweise der Behörde beachten |
| Unsplash, Pexels, Pixabay | nein | Eigene Lizenzen, nicht CC0 |
| KI-erzeugte Bilder | nein (Vorschlag) | Rechtslage unklar |

### 8.3 Quellenliste

Die Datei `public/motive/quellen.json` beschreibt jedes Motiv. Der Bildschirm Info zeigt die Liste.

```json
{
  "id": "alpensee",
  "titel": { "de": "Bergsee am Morgen", "en": "Mountain lake at dawn" },
  "thema": "landschaft",
  "urheber": "Name",
  "quelle": "https://…",
  "lizenz": "CC0-1.0",
  "abgerufen": "2026-12-22",
  "bearbeitung": "zugeschnitten, verkleinert auf 2048 px"
}
```

Erlaubte Werte für `lizenz`: `CC0-1.0`, `PDM-1.0`, `eigen` und `gemeinfrei`. Bei `gemeinfrei` nennt das Feld `hinweis` den Grund, zum Beispiel „PD-Art, Maler † 1569“ (alte Gemälde) oder „PD-USGov-NPS“ (Werk einer US-Bundesbehörde).

Ein Test prüft: Jede Bilddatei in `public/motive/` hat einen Eintrag und eine Vorschau `<id>.thumb.webp`. Jede Lizenz hat einen erlaubten Wert. Bei `gemeinfrei` ist `hinweis` gefüllt. Jede Datei ist höchstens 400 KB groß.

Stand 25.12.2026: 18 Motive, Lizenzen an den Quellen oder über die Commons-API geprüft. Liste und verworfene Kandidaten: `docs/motive-kandidaten.md`.

## 9. Repo und Katalog

### 9.1 Repo `bildpuzzelei`

```
src/cut/      Generator (rein): PRNG, Ströme, Prüfung, Rand, Kantennetz
src/cut/patterns/  ein Modul je Muster; Version 1: klassisch.js
src/table/    Tisch-Logik (rein): Gruppen, Einrasten, Rahmen, Ablage, Index
src/render/   Teile schneiden (Web Worker), Zeichnen, Trefferprüfung
src/image/    Bild laden, drehen, verkleinern, neu kodieren
src/store/    IndexedDB, localStorage, truegames.progress
src/ui/       Bildschirme, Gesten, Leiste
src/i18n/     de.js, en.js
public/       Startmotive, Schriften (WOFF2), Icons, Service Worker
lab/          Schneide-Labor: Seite zum Ansehen der Schnitte mit Startwert
test/         Generator, Tisch, Bild, Speicher, E2E
docs/         spiel.md (diese Datei), architektur.md
```

### 9.2 Katalog-Eintrag (Entwurf)

- `title`, `description`, `tags` und `saveInfo` auf Deutsch und Englisch.
- `id: bildpuzzelei`, `type: pwa`, Kategorie `denken` oder `entspannen`, `orientation: any`, `durationMin: 15`, `offline: true`, `ageRating.usk: 0`, `isOwnTitle: true`, `hasDemoOrLite: false`.
- `web.url`: `https://bildpuzzelei.byoernn.workers.dev/`. `web.allowedHosts`: nur dieser Host. Eine eigene Herkunft je Spiel ist Pflicht, siehe architektur.md, Kapitel 7.
- `saveInfo`: „Bilder und Puzzle bleiben nur auf diesem Gerät. Kein Upload.“
- `truegamesProgress: true`, wenn das Spiel `truegames.progress` v1 schreibt (7.5).
- Kuratierung nach `truegames-catalog/CONTRIBUTING.md`: keine Käufe, keine Demo, keine Werbung, kein Tracking, keine Fremd-Hosts, läuft in der Android-WebView mit Touch, Start ohne Netz.

## 10. Tests

| Ebene | Was | Werkzeug |
| --- | --- | --- |
| Raster | Tabelle aus 3.3 für 5 Seitenverhältnisse und 6 Teilezahlen; `q` im erlaubten Bereich; Untergrenze 40 px | `node --test` |
| Netz | Jede innere Kante gehört zu genau 2 Teilen, jede Randkante zu 1; jeder Umriss ist geschlossen | `node --test` |
| Form | Kein Umriss schneidet sich selbst; Summe der Teilflächen = Puzzlefläche ± 0,0001 % (mit Rand verborgen ± 5 %, weil Randnasen über die Puzzlefläche hinausgehen); kleinstes Teil ≥ 30 % der mittleren Fläche | `node --test`, 1000 Startwerte je Muster |
| Nasen | Keine Nase schneidet eine andere Kante (3.7) | `node --test` |
| Determinismus | Feste Prüfsummen des Netzes für 20 Startwerte je Muster und `gen`; gleiche Prüfsummen in Node, Chromium und WebKit | `node --test`, `tools/check-browsers.mjs` |
| Tisch | Einrasten nur bei gleicher Drehung und Abstand unter `τ`; Ketten-Einrasten; Rahmen; Fertig-Erkennung; Laden und Speichern des Stands | `node --test` |
| Bild | EXIF-Drehung, Verkleinern, Metadaten entfernt, Mindestgröße, kaputte Datei, Ziehen auf das Fenster, Ausschnitt, Löschen | `test/e2e/bild.mjs` mit Testbildern in `test/fixtures/` |
| Ausschnitt | Seitenverhältnis, feste Ecke, Mindestgröße 300 px, im Bild | `node --test` |
| Leistung | Ziele aus 4.4 auf Referenzgeräten | Messseite im Labor, manuell |
| E2E | Startmotiv puzzeln (Testhilfe löst bis auf 1 Teil), Bild über `setInputFiles`, Touch-Emulation, Fortsetzen nach Neuladen | Playwright |
| Sprachen | gleiche Schlüssel und Platzhalter in `de.js` und `en.js`; jeder im Code genutzte Schlüssel existiert | `node --test` |
| Motive | Quellenliste vollständig, nur erlaubte Lizenzen, Größe je Motiv ≤ 400 KB | `node --test` |
| Fortschritt | Schwellen der Erfolge; `truegames.progress` ist gültig nach Format v1; Erfolg nach dem Lösen | `node --test`, `test/e2e/play.mjs` |
| Datenschutz | Keine Anfrage an fremde Hosts, keine Anfrage mit Bilddaten, keine Cookies | Playwright-Netzwerkprüfung |
| Offline | Start und neues Puzzle mit Startmotiv ohne Netz nach erstem Besuch, Neuladen ohne Netz | `test/e2e/offline.mjs` |
| App | Bildauswahl in der TrueGames-App, sobald die App sie kann (2.4) | Testgerät, manuell |

## 11. Meilensteine

1. **M0** Design abgenommen, offene Fragen beantwortet. Erledigt am 22.12.2026.
2. **M1** Schneide-Labor: Generator mit Modul-Schnittstelle (3.10) und Muster Klassisch, PRNG, Prüfung, Laborseite mit Startwert und Linienansicht, alle Generator-Tests. Erledigt am 22.12.2026. Offen: Prüfsummen in WebKit (nicht in der Testumgebung installiert).
3. **M2** Spielbar: Teile schneiden im Worker, Tisch, Ziehen, Zoom, Einrasten, Gruppen, Rahmen, Ablage, Startmotive, Speichern und Fortsetzen. Erledigt am 22.12.2026, mit Zusätzen und Vorlage Knifflig aus M4. Offen für M5: Animation beim Drehen, zweiter Schatten beim Anheben, Tastatur, Töne.
4. **M3** Eigenes Bild: Galerie, Kamera, EXIF, Verkleinern, Ausschnitt, Meine Bilder, Speicherplatz. Erledigt am 22.12.2026, mit Einfügen und Ziehen auf dem Desktop. Die Änderung in `truegames-android` (2.4) liegt als eigener Branch vor. Offen: HEIC auf echten Android-Geräten prüfen; Hinweis in der App, solange sie keine Bildauswahl kann.
5. **M4** Zusätze: Drehen, Rand verborgen, Gleichförmig, Vorlage Knifflig.
6. **M5** Feinschliff: Leistung auf gängigen und schwachen Geräten, Anzeige von Zeit und Teilen am Platz, Töne, Vibration, Tastatur, Tipp, Ergebnis, Deutsch und Englisch vollständig. Tipp, Animation beim Drehen, Töne, Schalter für Vibration, Tastatur, zweiter Schatten, Sperre, Bereich und Diagnose erledigt am 22.12.2026. Messseite, schnelleres Verschieben, 1500 Teile, Anzeige von Zeit und Teilen, Ergebnis und Prüfung von Deutsch und Englisch erledigt am 23.12.2026. Offen: Messung auf einem schwachen Gerät und einem iPhone.

   Sprachprüfung 23.12.2026: 160 Texte in beiden Sprachen, gleiche Platzhalter. Behoben: „gemeinfrei“ und „Maler“ in der Quellenliste standen auch auf Englisch auf Deutsch. Bleibt Deutsch: Urheber-Namen (Eigennamen, z. B. „Pieter Bruegel der Ältere“), `description` in `index.html` und im Manifest (eine Sprache je Datei; die App zeigt den Katalogtext).
7. **M6** Katalogreif: 12 Startmotive mit Quellenliste, PWA offline, `truegames.progress`, Screenshots, Kuratierungs-Checkliste, Katalog-Eintrag. Am 22.12.2026 erledigt: Startmotive, PWA offline (Service Worker, Manifest, Icons), `truegames.progress`. Umzug auf eine eigene Herkunft (Cloudflare Worker) erledigt; GitHub Pages ist abgeschaltet. Screenshots, Icon, Cover und Kuratierungs-Checkliste erledigt ([kuratierung.md](kuratierung.md), Bilder und Entwurf des Eintrags in `docs/katalog/`). Den Katalog-Eintrag legt die Katalog-Sitzung an.

Nach Version 1, jedes als eigenes Modul (3.10): Muster Wellig, Unregelmäßig, Waben, Scherben. Außerdem möglich: Puzzle mit Startmotiv per Code teilen, gemeinsames Puzzeln über den TrueGames CoreService (braucht Bild-Upload und ein eigenes Datenschutz-Konzept).
