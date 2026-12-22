// Muster Klassisch (spiel.md, 3.4 und 3.6): Raster, leicht verschobene Knoten, Nasen und Löcher.
import { gridFor } from '../layout.js';

const JITTER = 0.08;

export default {
  id: 'klassisch',
  gen: 1,
  rotStep: 90,
  extras: ['drehen', 'randVerborgen', 'gleichfoermig'],

  layout(w, h, n) {
    return gridFor(w, h, n);
  },

  /** Knoten (c+1)·(r+1), Index y·(c+1)+x. Innere Knoten wandern bis ±8 % der Teilgröße. */
  nodes(L, rng, extras) {
    const { c, r, cw, ch } = L;
    const j = extras.gleichfoermig ? 0 : JITTER;
    const xy = new Float64Array((c + 1) * (r + 1) * 2);
    for (let y = 0; y <= r; y++)
      for (let x = 0; x <= c; x++) {
        const i = y * (c + 1) + x;
        const innerX = x > 0 && x < c, innerY = y > 0 && y < r;
        // Jeder Knoten zieht genau zwei Zahlen, damit die Folge nicht von der Lage abhängt.
        const jx = rng.range(-j, j) * cw, jy = rng.range(-j, j) * ch;
        xy[2 * i] = x * cw + (innerX ? jx : 0);
        xy[2 * i + 1] = y * ch + (innerY ? jy : 0);
      }
    return xy;
  },

  /**
   * Kanten: zuerst waagrechte (Zeile y, Spalte x), dann senkrechte (Spalte x, Zeile y).
   * l und r sind die Teile links und rechts der Richtung a → b (y nach unten); -1 ist der Rand.
   */
  topology(L) {
    const { c, r } = L;
    const node = (x, y) => y * (c + 1) + x;
    const piece = (x, y) => (x < 0 || y < 0 || x >= c || y >= r ? -1 : y * c + x);
    const edges = [];
    const H = (x, y) => y * c + x;
    const V = (x, y) => (r + 1) * c + x * r + y;
    for (let y = 0; y <= r; y++)
      for (let x = 0; x < c; x++)
        edges.push({ a: node(x, y), b: node(x + 1, y), l: piece(x, y - 1), r: piece(x, y), dir: 'h' });
    for (let x = 0; x <= c; x++)
      for (let y = 0; y < r; y++)
        edges.push({ a: node(x, y), b: node(x, y + 1), l: piece(x, y), r: piece(x - 1, y), dir: 'v' });
    const pieces = [];
    for (let y = 0; y < r; y++)
      for (let x = 0; x < c; x++) {
        // Umlauf im Uhrzeigersinn: oben →, rechts ↓, unten ←, links ↑. Vorzeichen: + vorwärts, − rückwärts (Index + 1).
        const e = [H(x, y) + 1, V(x + 1, y) + 1, -(H(x, y + 1) + 1), -(V(x, y) + 1)];
        pieces.push({ col: x, row: y, edges: e, border: x === 0 || y === 0 || x === c - 1 || y === r - 1 });
      }
    for (const e of edges) e.border = e.l < 0 || e.r < 0;
    return { edges, pieces };
  },

  /**
   * Profil in (u, v). v > 0 zeigt zur Seite r: Bei s = +1 hat das Teil l die Nase.
   * opts.scale verkleinert die Nase bei Wiederholungen (spiel.md, 3.7).
   */
  profile(edge, rng, opts) {
    if (edge.border && !opts.extras.randVerborgen) return [[0, 0], [1, 0]];
    let s, c, t, ja, je, jc, jd;
    if (opts.extras.gleichfoermig && !edge.border) {
      // Waagrechte Nasen zeigen nach unten (Seite r), senkrechte nach rechts (Seite l).
      s = edge.dir === 'h' ? 1 : -1; c = 0.5; t = 0.1; ja = je = jc = jd = 0;
    } else {
      s = rng.sign();
      c = 0.5 + rng.range(-0.05, 0.05);
      t = rng.range(0.09, 0.115);
      ja = rng.range(-0.04, 0.04); je = rng.range(-0.04, 0.04);
      jc = rng.range(-0.02, 0.02); jd = rng.range(-0.02, 0.02);
    }
    t *= opts.scale;
    const P = [
      [0, 0], [0.2, ja], [c + jd, -t + jc], [c - t, t + jc],
      [c - 2.2 * t, 3.2 * t + jc], [c + 2.2 * t, 3.2 * t + jc], [c + t, t + jc],
      [c - jd, -t + jc], [0.8, je], [1, 0],
    ];
    return P.map(([u, v]) => [u, v * s]);
  },

  /** Letzter Ausweg nach 8 Versuchen: flache Welle ohne Nase. */
  fallback(edge, rng) {
    const a = rng.range(0.02, 0.05) * rng.sign();
    return [[0, 0], [1 / 3, a], [2 / 3, -a], [1, 0]];
  },
};
