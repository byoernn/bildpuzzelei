// Schneider (spiel.md, 4.1): Teile als Bitmaps mit Prägerand und Schatten, dazu Alpha-Masken.
// Läuft im Worker mit OffscreenCanvas oder als Ersatz auf der Seite.
import { piecePath, piecePolygon } from '../cut/index.js';

export const MASK_DIV = 4; // Maske in Viertelauflösung

/**
 * Schneidet die Teile i0 … i1−1.
 * @param net Kantennetz
 * @param img ImageBitmap oder Canvas des Ausschnitts (Größe net.w × net.h, beliebig skaliert)
 * @param scale Arbeitsauflösung: Bildpunkte der Teile je Puzzle-Einheit
 * @param makeCanvas (w, h) → Canvas mit 2D-Kontext
 * @param toBitmap (canvas) → ImageBitmap oder Canvas
 */
export function cutRange(net, img, scale, makeCanvas, toBitmap, i0, i1) {
  const out = [];
  const shadow = 3, pad = (shadow + 2) / scale;
  const iw = img.width, ih = img.height, sx = iw / net.w, sy = ih / net.h;
  for (let i = i0; i < i1; i++) {
    const poly = piecePolygon(net, i);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < poly.length; k += 2) {
      x0 = Math.min(x0, poly[k]); x1 = Math.max(x1, poly[k]);
      y0 = Math.min(y0, poly[k + 1]); y1 = Math.max(y1, poly[k + 1]);
    }
    const bx = x0 - pad, by = y0 - pad;
    const pw = Math.ceil((x1 - x0 + 2 * pad) * scale), ph = Math.ceil((y1 - y0 + 2 * pad) * scale);
    const bw = pw / scale, bh = ph / scale;
    const path = new Path2D(piecePath(net, i, -bx, -by));

    const cv = makeCanvas(pw, ph);
    const g = cv.getContext('2d');
    g.scale(scale, scale);
    // Bild auf einer Form, die 1 px über den Umriss reicht: So überlappen sich Nachbarn an der Fuge.
    // Endet beides genau am Umriss, scheinen in den geglätteten Randpixeln Tisch und Schatten als dunkle Striche durch.
    g.lineWidth = 2 / scale; g.lineJoin = 'round';
    g.fill(path); g.stroke(path);
    g.globalCompositeOperation = 'source-in';
    g.drawImage(img, bx * sx, by * sy, bw * sx, bh * sy, 0, 0, bw, bh);
    // Schatten darunter, einmal vorgerendert (kein shadowBlur zur Laufzeit, spiel.md 4.3)
    g.save();
    g.globalCompositeOperation = 'destination-over';
    g.shadowColor = 'rgba(0,0,0,0.45)';
    g.shadowBlur = shadow;
    g.shadowOffsetX = 0.8; g.shadowOffsetY = 1.2;
    g.fillStyle = '#000';
    g.fill(path);
    g.restore();
    g.globalCompositeOperation = 'source-over';
    g.save();
    g.clip(path);
    // Prägerand: oben links hell, unten rechts dunkel, je 1,5 px innerhalb des Teils
    const lw = 3 / scale, o = 1.2 / scale;
    g.lineWidth = lw;
    g.translate(o, o); g.strokeStyle = 'rgba(255,255,255,0.38)'; g.stroke(path);
    g.translate(-2 * o, -2 * o); g.strokeStyle = 'rgba(0,0,0,0.32)'; g.stroke(path);
    g.restore();

    // Trefferzone in Viertelauflösung
    const mw = Math.max(1, Math.ceil(pw / MASK_DIV)), mh = Math.max(1, Math.ceil(ph / MASK_DIV));
    const mc = makeCanvas(mw, mh), mg = mc.getContext('2d', { willReadFrequently: true });
    mg.scale(scale / MASK_DIV, scale / MASK_DIV);
    mg.fill(path);
    const a = mg.getImageData(0, 0, mw, mh).data;
    const mask = new Uint8Array(mw * mh);
    for (let k = 0; k < mask.length; k++) mask[k] = a[4 * k + 3] > 100 ? 1 : 0;

    out.push({ i, bx, by, bw, bh, mw, mh, mask, bmp: toBitmap(cv) });
  }
  return out;
}
