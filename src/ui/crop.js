// Ausschnitt wählen (spiel.md, 2.3): Rechteck mit vier Eckgriffen über dem Bild.
import { ownTouch } from './touch.js';
import { MIN_SIDE } from '../image/encode.js';

export const ASPECTS = { frei: null, '1:1': 1, '4:3': 4 / 3, '3:4': 3 / 4, '16:9': 16 / 9, '9:16': 9 / 16 };
const HANDLE = 24; // Greifbereich in CSS-px

/** Größtes Rechteck mit Seitenverhältnis a im Bild W × H, Mitte möglichst bei (cx, cy). */
export function fitAspect(W, H, a, cx = W / 2, cy = H / 2) {
  if (!a) return { x: 0, y: 0, w: W, h: H };
  let w = Math.min(W, H * a), h = w / a;
  const x = Math.max(0, Math.min(W - w, cx - w / 2)), y = Math.max(0, Math.min(H - h, cy - h / 2));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

/** Kleinste erlaubte Seite: 300 px, aber nie größer als das Bild. */
function minSide(W, H) { return Math.min(MIN_SIDE, W, H); }

/**
 * Neues Rechteck beim Ziehen an einer Ecke. F ist die feste gegenüberliegende Ecke, P der Zeiger (Bildpixel).
 * Exportiert für Tests.
 */
export function resizeFromCorner(W, H, F, P, a) {
  const sx = P[0] >= F[0] ? 1 : -1, sy = P[1] >= F[1] ? 1 : -1;
  const maxW = sx > 0 ? W - F[0] : F[0], maxH = sy > 0 ? H - F[1] : F[1];
  const m = minSide(W, H);
  let w = Math.min(maxW, Math.abs(P[0] - F[0])), h = Math.min(maxH, Math.abs(P[1] - F[1]));
  if (a) {
    w = Math.max(w, h * a); h = w / a;
    if (w > maxW) { w = maxW; h = w / a; }
    if (h > maxH) { h = maxH; w = h * a; }
    if (Math.min(w, h) < m) { if (w < h) { w = m; h = w / a; } else { h = m; w = h * a; } }
    if (w > maxW || h > maxH) return null; // kein Platz in dieser Richtung
  } else {
    w = Math.max(w, Math.min(m, maxW)); h = Math.max(h, Math.min(m, maxH));
  }
  const x = sx > 0 ? F[0] : F[0] - w, y = sy > 0 ? F[1] : F[1] - h;
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

export class CropView {
  /**
   * @param canvas Leinwand der Vorschau
   * @param img ImageBitmap des ganzen Bildes
   * @param onChange (rect, final) → void. final = Ziehen beendet
   */
  constructor(canvas, img, rect, onChange) {
    Object.assign(this, { canvas, img, rect, onChange });
    this.W = img.width; this.H = img.height;
    this.aspect = null;
    this.drag = null;
    this.net = null;
    canvas.style.touchAction = 'none';
    ownTouch(canvas);
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', () => this.up());
    canvas.addEventListener('pointercancel', () => this.up());
  }

  setAspect(name) {
    this.aspect = ASPECTS[name] ?? null;
    const r = this.rect;
    this.rect = this.aspect ? fitAspect(this.W, this.H, this.aspect, r.x + r.w / 2, r.y + r.h / 2) : { x: 0, y: 0, w: this.W, h: this.H };
    this.onChange(this.rect, true);
  }

  layout(boxW, boxH) {
    this.s = Math.min(boxW / this.W, boxH / this.H);
    this.dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const cw = this.W * this.s, ch = this.H * this.s;
    this.canvas.width = Math.round(cw * this.dpr); this.canvas.height = Math.round(ch * this.dpr);
    this.canvas.style.width = `${cw}px`; this.canvas.style.height = `${ch}px`;
  }

  /** Zeichnet Bild, abgedunkelten Rand, Schnittlinien des Netzes (relativ zum Ausschnitt) und Griffe. */
  draw(net = this.net) {
    this.net = net;
    const { s, dpr, rect: r } = this, g = this.canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.drawImage(this.img, 0, 0, this.W * s, this.H * s);
    const full = r.x === 0 && r.y === 0 && r.w === this.W && r.h === this.H;
    if (!full) {
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.beginPath();
      g.rect(0, 0, this.W * s, this.H * s);
      g.rect(r.x * s, r.y * s, r.w * s, r.h * s);
      g.fill('evenodd');
    }
    if (net && !this.drag) {
      g.save();
      g.translate(r.x * s, r.y * s);
      g.lineWidth = 1.2;
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.beginPath();
      for (const e of net.edges) {
        const p = e.pts;
        g.moveTo(p[0] * s, p[1] * s);
        if (p.length === 4) g.lineTo(p[2] * s, p[3] * s);
        else for (let j = 2; j < p.length; j += 6) g.bezierCurveTo(p[j] * s, p[j + 1] * s, p[j + 2] * s, p[j + 3] * s, p[j + 4] * s, p[j + 5] * s);
      }
      g.stroke();
      g.restore();
    }
    // Rahmen und Eckgriffe
    g.lineWidth = 2;
    g.strokeStyle = '#fff';
    g.strokeRect(r.x * s + 1, r.y * s + 1, r.w * s - 2, r.h * s - 2);
    const L = 18;
    g.lineWidth = 5; g.lineCap = 'round';
    for (const [cx, cy, dx, dy] of this.corners().map(([x, y], i) => [x * s, y * s, i % 2 ? -1 : 1, i > 1 ? -1 : 1])) {
      g.beginPath();
      g.moveTo(cx + dx * 2.5, cy + dy * (L + 2.5)); g.lineTo(cx + dx * 2.5, cy + dy * 2.5); g.lineTo(cx + dx * (L + 2.5), cy + dy * 2.5);
      g.stroke();
    }
  }

  corners() {
    const r = this.rect;
    return [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]];
  }

  toImage(e) {
    const b = this.canvas.getBoundingClientRect();
    return [(e.clientX - b.left) / this.s, (e.clientY - b.top) / this.s];
  }

  down(e) {
    const p = this.toImage(e), tol = HANDLE / this.s;
    const cs = this.corners();
    let k = -1, best = tol * tol;
    cs.forEach(([x, y], i) => { const d = (x - p[0]) ** 2 + (y - p[1]) ** 2; if (d < best) { best = d; k = i; } });
    const r = this.rect;
    if (k >= 0) this.drag = { kind: 'corner', fixed: cs[3 - k] };
    else if (p[0] > r.x && p[0] < r.x + r.w && p[1] > r.y && p[1] < r.y + r.h) this.drag = { kind: 'move', p0: p, r0: { ...r } };
    else return;
    this.canvas.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  }

  move(e) {
    if (!this.drag) return;
    const p = this.toImage(e), W = this.W, H = this.H;
    if (this.drag.kind === 'move') {
      const { p0, r0 } = this.drag;
      this.rect = { ...r0, x: Math.round(Math.max(0, Math.min(W - r0.w, r0.x + p[0] - p0[0]))), y: Math.round(Math.max(0, Math.min(H - r0.h, r0.y + p[1] - p0[1]))) };
    } else {
      const P = [Math.max(0, Math.min(W, p[0])), Math.max(0, Math.min(H, p[1]))];
      const r = resizeFromCorner(W, H, this.drag.fixed, P, this.aspect);
      if (r) this.rect = r;
    }
    this.onChange(this.rect, false);
    this.draw(null);
  }

  up() {
    if (!this.drag) return;
    this.drag = null;
    this.onChange(this.rect, true);
  }
}
