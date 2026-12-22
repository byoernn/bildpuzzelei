// Geometrie-Hilfen für den Generator. Nur Grundrechenarten (spiel.md, 3.2).

export const STEPS = 12; // Punkte pro Bézier-Segment beim Zerlegen (spiel.md, 3.7)

/** Wandelt ein Profil in (u, v) in Bildpunkte um: p = a + u·(b − a) + v·n, n = (b − a) um 90° gedreht. */
export function placeProfile(profile, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const out = new Float64Array(profile.length * 2);
  for (let i = 0; i < profile.length; i++) {
    const u = profile[i][0], v = profile[i][1];
    out[2 * i] = ax + u * dx - v * dy;
    out[2 * i + 1] = ay + u * dy + v * dx;
  }
  return out;
}

/** Zerlegt eine Kante (2 Punkte = gerade, sonst 1 + 3k Kontrollpunkte) in einen Linienzug. */
export function flatten(pts) {
  const n = pts.length / 2;
  if (n === 2) return Float64Array.from(pts);
  const segs = (n - 1) / 3;
  const out = new Float64Array((segs * STEPS + 1) * 2);
  out[0] = pts[0]; out[1] = pts[1];
  let k = 2;
  for (let s = 0; s < segs; s++) {
    const o = s * 6;
    const x0 = pts[o], y0 = pts[o + 1], x1 = pts[o + 2], y1 = pts[o + 3];
    const x2 = pts[o + 4], y2 = pts[o + 5], x3 = pts[o + 6], y3 = pts[o + 7];
    for (let i = 1; i <= STEPS; i++) {
      const t = i / STEPS, m = 1 - t;
      const a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t;
      out[k++] = a * x0 + b * x1 + c * x2 + d * x3;
      out[k++] = a * y0 + b * y1 + c * y2 + d * y3;
    }
  }
  return out;
}

/** Echter Schnitt zweier Strecken (Berührung an Endpunkten zählt nicht). */
export function segmentsCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Quadrat des Abstands von Punkt p zur Strecke ab. */
export function distSqPointSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l = dx * dx + dy * dy;
  let t = l > 0 ? ((px - ax) * dx + (py - ay) * dy) / l : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = ax + t * dx - px, y = ay + t * dy - py;
  return x * x + y * y;
}

/** Fläche eines geschlossenen Linienzugs (Gaußsche Trapezformel), positiv im Uhrzeigersinn bei y nach unten. */
export function polygonArea(poly) {
  let a = 0;
  const n = poly.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) a += poly[2 * j] * poly[2 * i + 1] - poly[2 * i] * poly[2 * j + 1];
  return a / 2;
}

/** Raster-Index für Strecken: findet Nachbarn schnell (spiel.md, 3.7). */
export class SegmentIndex {
  constructor(cell) { this.cell = cell; this.map = new Map(); }
  key(ix, iy) { return ix * 73856093 ^ iy * 19349663; }
  add(edge, poly) {
    for (let i = 0; i + 3 < poly.length; i += 2) {
      const x0 = Math.min(poly[i], poly[i + 2]), x1 = Math.max(poly[i], poly[i + 2]);
      const y0 = Math.min(poly[i + 1], poly[i + 3]), y1 = Math.max(poly[i + 1], poly[i + 3]);
      for (let ix = Math.floor(x0 / this.cell); ix <= Math.floor(x1 / this.cell); ix++)
        for (let iy = Math.floor(y0 / this.cell); iy <= Math.floor(y1 / this.cell); iy++) {
          const k = this.key(ix, iy);
          let l = this.map.get(k);
          if (!l) this.map.set(k, (l = []));
          l.push(edge, i, poly);
        }
    }
  }
  /** Ruft fn(edge, i, poly) für alle Strecken in Zellen nahe dem Rechteck auf. */
  near(x0, y0, x1, y1, pad, fn) {
    const seen = new Set();
    for (let ix = Math.floor((x0 - pad) / this.cell); ix <= Math.floor((x1 + pad) / this.cell); ix++)
      for (let iy = Math.floor((y0 - pad) / this.cell); iy <= Math.floor((y1 + pad) / this.cell); iy++) {
        const l = this.map.get(this.key(ix, iy));
        if (!l) continue;
        for (let k = 0; k < l.length; k += 3) {
          const id = l[k] * 100000 + l[k + 1];
          if (seen.has(id)) continue;
          seen.add(id);
          if (fn(l[k], l[k + 1], l[k + 2]) === false) return false;
        }
      }
    return true;
  }
}
