// Motiv des Tages auf der Startseite: Bild mit echten Schnittlinien und einem herausgehobenen Teil.
import { cut, piecePath, piecePolygon } from '../cut/index.js';

/** Tageszahl in lokaler Zeit. Gleicher Tag = gleiches Motiv und gleiche Schnitte. */
export function dayNumber(now = new Date()) {
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
}

/**
 * Zeichnet das Motiv in wrap (Elemente .held-canvas und .held-teil).
 * @param img ImageBitmap des Motivs
 */
export function drawHero(wrap, img, seed) {
  const base = wrap.querySelector('.held-canvas'), lift = wrap.querySelector('.held-teil');
  const r = wrap.getBoundingClientRect();
  const W = r.width, H = r.height;
  if (!W || !H) return;
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const iw = img.width, ih = img.height;
  const s = Math.max(W / iw, H / ih), ox = (W - iw * s) / 2, oy = (H - ih * s) / 2;
  const net = cut({ w: iw, h: ih, n: 24, seed });

  base.width = Math.round(W * dpr); base.height = Math.round(H * dpr);
  const g = base.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.drawImage(img, ox, oy, iw * s, ih * s);
  // Schnittlinien, zart
  g.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
  g.lineWidth = 1.3 / s;
  g.strokeStyle = 'rgba(255,255,255,0.32)';
  g.beginPath();
  for (const e of net.edges) {
    if (e.border) continue;
    const p = e.pts;
    g.moveTo(p[0], p[1]);
    if (p.length === 4) g.lineTo(p[2], p[3]);
    else for (let j = 2; j < p.length; j += 6) g.bezierCurveTo(p[j], p[j + 1], p[j + 2], p[j + 3], p[j + 4], p[j + 5]);
  }
  g.stroke();

  // Teil wählen: innen, nahe rechts oben im sichtbaren Bereich (dort stört es den Text unten links nicht)
  let best = -1, bestD = Infinity;
  const tx = (W * 0.68 - ox) / s, ty = (H * 0.42 - oy) / s;
  net.pieces.forEach((p, i) => {
    if (p.border) return;
    const d = (p.cx - tx) ** 2 + (p.cy - ty) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  if (best < 0) { lift.hidden = true; return; }

  // Loch: dunkel mit weicher Kante
  const hole = new Path2D(piecePath(net, best));
  g.save();
  g.fillStyle = 'rgba(18,13,9,0.78)';
  g.fill(hole);
  g.lineWidth = 2.5 / s; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.stroke(hole);
  g.restore();

  // Teil in eigener Leinwand, damit es per CSS schweben kann
  const poly = piecePolygon(net, best);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < poly.length; k += 2) {
    x0 = Math.min(x0, poly[k]); x1 = Math.max(x1, poly[k]); y0 = Math.min(y0, poly[k + 1]); y1 = Math.max(y1, poly[k + 1]);
  }
  const pad = 18;
  const pw = (x1 - x0) * s + 2 * pad, ph = (y1 - y0) * s + 2 * pad;
  lift.width = Math.round(pw * dpr); lift.height = Math.round(ph * dpr);
  lift.style.width = `${pw}px`; lift.style.height = `${ph}px`;
  const d = Math.min(net.frame.w / net.c, net.frame.h / net.r) * s;
  lift.style.left = `${ox + x0 * s - pad + d * 0.32}px`;
  lift.style.top = `${oy + y0 * s - pad - d * 0.42}px`;
  const q = lift.getContext('2d');
  const m = [dpr * s, 0, 0, dpr * s, dpr * (pad - x0 * s), dpr * (pad - y0 * s)];
  q.setTransform(...m);
  const path = new Path2D(piecePath(net, best));
  q.save();
  q.shadowColor = 'rgba(0,0,0,0.6)'; q.shadowBlur = 16 * dpr; q.shadowOffsetY = 10 * dpr;
  q.fillStyle = '#000'; q.fill(path);
  q.restore();
  q.save();
  q.clip(path);
  q.drawImage(img, 0, 0);
  q.lineWidth = 3 / s;
  q.translate(1.2 / s, 1.2 / s); q.strokeStyle = 'rgba(255,255,255,0.65)'; q.stroke(path);
  q.translate(-2.4 / s, -2.4 / s); q.strokeStyle = 'rgba(0,0,0,0.35)'; q.stroke(path);
  q.restore();
  lift.hidden = false;
}
