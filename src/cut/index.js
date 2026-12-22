// Der Schneide-Generator (spiel.md, Kapitel 3). Rein, ohne DOM, deterministisch.
// Erlaubt: + − × ÷, Math.sqrt, Math.floor, Math.round, Math.min, Math.max, Math.abs, Math.imul.
// Verboten: Math.random, Math.sin, Math.cos, Math.exp, Math.pow, Math.log (spiel.md, 3.2).
import { stream } from './rng.js';
import { placeProfile, flatten, segmentsCross, distSqPointSeg, SegmentIndex } from './geom.js';
import klassisch from './patterns/klassisch.js';

export const PATTERNS = { klassisch };
export const RETRIES = 8;
/** Mindestabstand einer Kante zu fremden Kanten, × Teilgröße d (spiel.md, 3.7). */
export const GAP = 0.1;
/** Um jeden Knoten bleibt ein Kreis frei von der Abstandsprüfung, × d: Dort treffen sich Kanten gewollt. */
export const FREE = 0.24;

/** Verkleinerung der Nase: Versuch 0–3 voll, danach je × 0,75 (ohne Potenz-Operator). */
function shrink(tryNo) {
  let s = 1;
  for (let i = 4; i <= tryNo; i++) s *= 0.75;
  return s;
}

const EXTRA_KEYS = ['drehen', 'randVerborgen', 'gleichfoermig'];

/**
 * Erzeugt das Kantennetz.
 * @param {{w:number,h:number,n:number,seed:number,pattern?:string,extras?:object}} o
 *   w, h: Größe des Ausschnitts in px; n: gewünschte Teilezahl; seed: Startwert (32 Bit).
 */
export function cut(o) {
  const P = PATTERNS[o.pattern ?? 'klassisch'];
  if (!P) throw new Error(`Unbekanntes Muster: ${o.pattern}`);
  const extras = {};
  for (const k of EXTRA_KEYS) extras[k] = !!o.extras?.[k] && P.extras.includes(k);
  const { w, h } = o;
  const seed = o.seed >>> 0;

  // Rand verborgen: Puzzlefläche um m = 0,4 × Teilgröße kleiner (spiel.md, 3.8).
  let frame = { x: 0, y: 0, w, h };
  let L = P.layout(w, h, o.n);
  if (extras.randVerborgen) {
    const m = 0.4 * Math.min(L.cw, L.ch);
    frame = { x: m, y: m, w: w - 2 * m, h: h - 2 * m };
    L = P.layout(frame.w, frame.h, o.n);
  }

  const nodes = P.nodes(L, stream(seed, 'knoten'), extras);
  for (let i = 0; i < nodes.length; i += 2) { nodes[i] += frame.x; nodes[i + 1] += frame.y; }
  const { edges, pieces } = P.topology(L);

  const size = Math.min(L.cw, L.ch);
  const minGap = GAP * size;
  const freeR = FREE * size;
  const index = new SegmentIndex(size / 2);
  const rng = stream(seed, 'kanten');
  const stats = { retries: 0, fallbacks: 0, straight: 0 };

  for (let e = 0; e < edges.length; e++) {
    const E = edges[e];
    const ax = nodes[2 * E.a], ay = nodes[2 * E.a + 1], bx = nodes[2 * E.b], by = nodes[2 * E.b + 1];
    let pts = null, poly = null;
    for (let tryNo = 0; tryNo <= RETRIES + 1 && !pts; tryNo++) {
      let prof;
      if (tryNo < RETRIES) prof = P.profile(E, rng, { extras, scale: shrink(tryNo) });
      else if (tryNo === RETRIES) { prof = P.fallback(E, rng); stats.fallbacks++; }
      else { prof = [[0, 0], [1, 0]]; stats.straight++; }
      const cand = placeProfile(prof, ax, ay, bx, by);
      const cpoly = flatten(cand);
      if (tryNo > RETRIES || accept(E, cpoly)) { pts = cand; poly = cpoly; }
      else stats.retries++;
    }
    E.pts = pts;
    index.add(e, poly);
  }

  // Prüfung einer neuen Kante gegen die schon fertigen Kanten (spiel.md, 3.7).
  function accept(E, poly) {
    const n = poly.length / 2;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = poly[2 * i], y = poly[2 * i + 1];
      if (x < 0 || y < 0 || x > w || y > h) return false; // muss im Bild bleiben
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const g2 = minGap * minGap;
    const endA = [poly[0], poly[1]], endB = [poly[2 * n - 2], poly[2 * n - 1]];
    const free2 = freeR * freeR;
    const nearEnd = (x, y) => {
      const ax = x - endA[0], ay = y - endA[1], bx = x - endB[0], by = y - endB[1];
      return ax * ax + ay * ay < free2 || bx * bx + by * by < free2;
    };
    return index.near(x0, y0, x1, y1, minGap, (other, j, op) => {
      const O = edges[other];
      const shared = O.a === E.a || O.a === E.b || O.b === E.a || O.b === E.b;
      const cx = op[j], cy = op[j + 1], dx = op[j + 2], dy = op[j + 3];
      for (let i = 0; i + 3 < poly.length; i += 2) {
        const ax = poly[i], ay = poly[i + 1], bx = poly[i + 2], by = poly[i + 3];
        if (shared && (nearEnd(ax, ay) || nearEnd(bx, by)) && (nearEnd(cx, cy) || nearEnd(dx, dy))) continue;
        if (segmentsCross(ax, ay, bx, by, cx, cy, dx, dy)) return false;
        if (!nearEnd(ax, ay) && !(shared && (nearEnd(cx, cy) || nearEnd(dx, dy)))
          && distSqPointSeg(ax, ay, cx, cy, dx, dy) < g2) return false;
      }
      return true;
    });
  }

  // Mittelpunkt jedes Teils für die richtige Lage auf dem Tisch.
  for (const p of pieces) {
    let sx = 0, sy = 0;
    for (const s of p.edges) { const E = edges[Math.abs(s) - 1]; const k = s > 0 ? E.a : E.b; sx += nodes[2 * k]; sy += nodes[2 * k + 1]; }
    p.cx = sx / p.edges.length; p.cy = sy / p.edges.length;
  }

  return {
    gen: P.gen, pattern: P.id, seed, w, h, frame, extras,
    c: L.c, r: L.r, n: pieces.length, rotStep: P.rotStep,
    nodes, edges, pieces, stats,
  };
}

/** Kontrollpunkte eines Teils im Uhrzeigersinn, als Liste von Kanten-Punktfolgen. */
export function pieceOutline(net, i) {
  return net.pieces[i].edges.map((s) => {
    const pts = net.edges[Math.abs(s) - 1].pts;
    if (s > 0) return pts;
    const r = new Float64Array(pts.length);
    for (let k = 0; k < pts.length; k += 2) { r[k] = pts[pts.length - 2 - k]; r[k + 1] = pts[pts.length - 1 - k]; }
    return r;
  });
}

/**
 * Geschlossener Linienzug eines Teils (für Tests, Trefferzonen und Flächen).
 * Jede Kante wird vorwärts zerlegt und bei Bedarf umgedreht. So haben beide Nachbarn exakt dieselben Punkte.
 */
export function piecePolygon(net, i) {
  const parts = net.pieces[i].edges.map((s) => {
    const f = flatten(net.edges[Math.abs(s) - 1].pts);
    if (s > 0) return f;
    const r = new Float64Array(f.length);
    for (let k = 0; k < f.length; k += 2) { r[k] = f[f.length - 2 - k]; r[k + 1] = f[f.length - 1 - k]; }
    return r;
  });
  const len = parts.reduce((s, p) => s + p.length - 2, 0);
  const out = new Float64Array(len);
  let k = 0;
  for (const p of parts) { out.set(p.subarray(0, p.length - 2), k); k += p.length - 2; }
  return out;
}

/** SVG-Pfad eines Teils. */
export function piecePath(net, i, dx = 0, dy = 0) {
  const f = (x) => Math.round(x * 100) / 100;
  let d = '';
  pieceOutline(net, i).forEach((pts, k) => {
    if (k === 0) d += `M${f(pts[0] + dx)} ${f(pts[1] + dy)}`;
    if (pts.length === 4) d += `L${f(pts[2] + dx)} ${f(pts[3] + dy)}`;
    else for (let j = 2; j < pts.length; j += 6)
      d += `C${f(pts[j] + dx)} ${f(pts[j + 1] + dy)} ${f(pts[j + 2] + dx)} ${f(pts[j + 3] + dy)} ${f(pts[j + 4] + dx)} ${f(pts[j + 5] + dy)}`;
  });
  return d + 'Z';
}

/** Prüfsumme des Netzes (FNV-1a über alle Kontrollpunkte als Float64). Gleich auf jeder Engine. */
export function netHash(net) {
  let h = 0x811c9dc5;
  const buf = new DataView(new ArrayBuffer(8));
  const feed = (x) => {
    buf.setFloat64(0, x);
    for (let i = 0; i < 8; i++) { h ^= buf.getUint8(i); h = Math.imul(h, 0x01000193); }
  };
  feed(net.gen); feed(net.c); feed(net.r);
  for (const E of net.edges) for (let i = 0; i < E.pts.length; i++) feed(E.pts[i]);
  return (h >>> 0).toString(16).padStart(8, '0');
}
