// Teilezahl auf Raster abbilden (spiel.md, 3.3). Ohne Logarithmus: |ln q| + 3·|ln k| ist
// monoton in Q·K³ mit Q = max(q, 1/q) und K = max(k, 1/k). Das vergleicht exakt gerundete Produkte.

export const MIN_PIECE_PX = 40;
export const PIECE_COUNTS = [12, 24, 49, 100, 200, 300, 500, 1000, 1500];
export const MAX_PIECES = 1500;     // nur Tablet und Desktop (spiel.md, 3.3)
export const MAX_PIECES_PHONE = 1000;
export const BIG_SCREEN_PX = 600;   // kurze Bildschirmseite in CSS-px ab der 1500 Teile erlaubt sind

/** Obergrenze des Geräts: 1500 bei kurzer Bildschirmseite ab 600 CSS-px (Tablet, Desktop), sonst 1000. */
export function deviceMaxPieces(screen = globalThis.screen) {
  const short = Math.min(screen?.width || 0, screen?.height || 0);
  return short >= BIG_SCREEN_PX ? MAX_PIECES : MAX_PIECES_PHONE;
}

/** Höchste Teilezahl, bei der jedes Teil mindestens MIN_PIECE_PX groß ist. */
export function maxPiecesFor(w, h, limit = MAX_PIECES) {
  return Math.max(4, Math.min(limit, Math.floor(w / MIN_PIECE_PX) * Math.floor(h / MIN_PIECE_PX)));
}

export function gridFor(w, h, n) {
  const N = Math.max(4, Math.min(n, maxPiecesFor(w, h)));
  let best = null;
  for (let c = 2; c <= N; c++) {
    const rs = new Set([Math.floor(N / c), Math.ceil(N / c), Math.round((c * h) / w)]);
    for (const r of rs) {
      if (r < 2) continue;
      const cw = w / c, ch = h / r;
      if (cw < MIN_PIECE_PX || ch < MIN_PIECE_PX) continue;
      const q = cw / ch;
      if (q < 0.8 || q > 1.25) continue;
      const Q = q >= 1 ? q : 1 / q;
      const k = (c * r) / N;
      const K = k >= 1 ? k : 1 / k;
      const cost = Q * K * K * K;
      if (!best || cost < best.cost || (cost === best.cost && Math.abs(c * r - N) < Math.abs(best.c * best.r - N)))
        best = { c, r, cost };
    }
  }
  if (!best) { // sehr schmale Bilder: Seitenverhältnis lockern
    const c = Math.max(2, Math.round(Math.sqrt((N * w) / h)));
    const r = Math.max(2, Math.round(N / c));
    best = { c, r, cost: Infinity };
  }
  return { c: best.c, r: best.r, n: best.c * best.r, cw: w / best.c, ch: h / best.r };
}
