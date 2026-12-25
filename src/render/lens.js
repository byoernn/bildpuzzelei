// Linse über dem gezogenen Teil (spiel.md, 6.5c). Rein: nur Lage und Größe, kein Zeichnen.
export const LENS_R = 70;       // Radius in CSS-px
export const LENS_BELOW = 44;   // nur für Teile, die am Bildschirm kleiner sind
const LENS_PIECE = 62, GAP = 14, EDGE = 4;

/** Vergrößerung für ein Teil mit size px am Bildschirm. 0: groß genug, keine Linse. */
export const lensScale = (size) => (size < LENS_BELOW ? Math.min(4, LENS_PIECE / size) : 0);

/**
 * Lage der Linse zum Teil bei (px, py) mit size px: darüber, oben am Bildschirm im Bogen zur Seite.
 * So verdeckt sie das Teil nie und springt nicht. side ist die bisherige Seite (−1, 1 oder 0).
 * @returns {{ y: number, dx: number, side: number }} Mitte: x = px + side·dx (vor dem Begrenzen), y
 */
export function lensPlace(px, py, size, side, { w, top }) {
  const d = LENS_R + GAP + size / 2, y = Math.max(top + LENS_R, py - d), dy = Math.abs(py - y);
  const dx = dy < d ? Math.sqrt(d * d - dy * dy) : 0;
  const fits = (s) => px + s * dx >= LENS_R + EDGE && px + s * dx <= w - LENS_R - EDGE;
  let s = side;
  if (dx < 1 || !s) s = px < w / 2 ? 1 : -1;
  if (dx >= 1 && !fits(s) && fits(-s)) s = -s;
  return { y, dx, side: s };
}

export const lensClampX = (x, w) => Math.max(LENS_R + EDGE, Math.min(w - LENS_R - EDGE, x));
