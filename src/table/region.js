// Bereiche (spiel.md, 6.5b): Das Bild teilt sich in ein Raster aus g × g Bereichen.
// Reine Funktionen, damit Tests sie ohne Browser prüfen können.
import { placeOf } from './hint.js';

/** Rastergröße je Teilezahl: bis 100 Teile 2 × 2, bis 400 Teile 3 × 3, bis 1000 Teile 4 × 4, sonst 5 × 5. */
export function gridSize(n) { return n <= 100 ? 2 : n <= 400 ? 3 : n <= 1000 ? 4 : 5; }

/** Erste Zeile (0-basiert) von Bereichsreihe i, wenn R Zeilen auf g Reihen verteilt sind. */
const start = (i, R, g) => Math.ceil((i * R) / g);

/** Bereich (0 … g²-1) von Teil p, nach seinem Platz im Rahmen. */
export function regionOf(net, p, g) {
  const { r, c } = placeOf(net, p);
  const rr = Math.floor(((r - 1) * g) / net.r), cc = Math.floor(((c - 1) * g) / net.c);
  return rr * g + cc;
}

/** Rechteck von Bereich k im Rahmen (Tischkoordinaten). Die Grenzen liegen auf Teilegrenzen. */
export function regionRect(net, k, g) {
  const F = net.frame, rr = Math.floor(k / g), cc = k % g;
  const r0 = start(rr, net.r, g), r1 = start(rr + 1, net.r, g);
  const c0 = start(cc, net.c, g), c1 = start(cc + 1, net.c, g);
  return { x: F.x + (F.w * c0) / net.c, y: F.y + (F.h * r0) / net.r, w: (F.w * (c1 - c0)) / net.c, h: (F.h * (r1 - r0)) / net.r };
}

/** Mitgliedschaft aller Teile in Bereich k als Uint8Array. */
export function regionMask(net, k, g) {
  const n = net.pieces.length, m = new Uint8Array(n);
  for (let p = 0; p < n; p++) m[p] = regionOf(net, p, g) === k ? 1 : 0;
  return m;
}
