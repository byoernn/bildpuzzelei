// Sortieren der Ablage nach Farbe (spiel.md, 6.2). Rein, ohne DOM: läuft auf der Seite und in Node.

/** Farbton 0..1, Sättigung 0..1 und Helligkeit 0..1 einer Farbe (0..255 je Kanal). */
export function hsl(r, g, b) {
  const hi = Math.max(r, g, b) / 255, lo = Math.min(r, g, b) / 255, d = hi - lo, l = (hi + lo) / 2;
  if (d < 1e-9) return [0, 0, l];
  const [R, G, B] = [r / 255, g / 255, b / 255];
  let h = hi === R ? (G - B) / d : hi === G ? 2 + (B - R) / d : 4 + (R - G) / d;
  if (h < 0) h += 6;
  return [h / 6, d / (1 - Math.abs(2 * l - 1)), l];
}

/**
 * Sortierschlüssel: zuerst Grau von dunkel nach hell, dann zwölf Farbfamilien im Farbkreis, darin von dunkel nach hell.
 * Familien statt fließender Farbtöne: So liegen helle und dunkle Teile einer Fläche beisammen.
 */
export function colorKey(r, g, b) {
  const [h, , l] = hsl(r, g, b);
  const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  const family = chroma < 0.08 ? 0 : 1 + (Math.round(h * 12) % 12);
  return family * 10 + l;
}

/** Sortiert Teile nach Farbe. rgb: je Teil drei Werte. Gleiche Schlüssel behalten ihre Reihenfolge. */
export function sortByColor(items, rgb) {
  const key = new Map(items.map((p) => [p, colorKey(rgb[3 * p], rgb[3 * p + 1], rgb[3 * p + 2])]));
  return [...items].sort((a, b) => key.get(a) - key.get(b));
}

/**
 * Mittlere Farbe je Teil aus einem kleinen Bild (RGBA, w × h), Fenster von 70 % der Teilgröße um den Mittelpunkt.
 */
export function pieceColors(net, data, w, h) {
  const out = new Float32Array(net.n * 3), sx = w / net.w, sy = h / net.h;
  const rx = (net.frame.w / net.c) * 0.35 * sx, ry = (net.frame.h / net.r) * 0.35 * sy;
  for (let p = 0; p < net.n; p++) {
    const x = net.pieces[p].cx * sx, y = net.pieces[p].cy * sy;
    const x0 = Math.max(0, Math.floor(x - rx)), x1 = Math.min(w - 1, Math.floor(x + rx));
    const y0 = Math.max(0, Math.floor(y - ry)), y1 = Math.min(h - 1, Math.floor(y + ry));
    let r = 0, g = 0, b = 0, k = 0;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const o = 4 * (j * w + i); r += data[o]; g += data[o + 1]; b += data[o + 2]; k++; }
    if (k) { out[3 * p] = r / k; out[3 * p + 1] = g / k; out[3 * p + 2] = b / k; }
  }
  return out;
}
