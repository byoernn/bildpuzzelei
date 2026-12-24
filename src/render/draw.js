// Zeichner (spiel.md, 4.3 und 6.2): Tisch, Rahmen, Gruppen, Ablage, Trefferprüfung.
import { MASK_DIV } from './cutter.js';
import { piecePath } from '../cut/index.js';

export const TRAY = 92;      // Breite der Ablage in CSS-px
export const CELL = 84;      // Platz je Teil in der Ablage
const BAR = 52;              // Höhe der Knopfzeile in der offenen Ablage
const SPIN_MS = 120;          // Dauer der Drehanimation
export const GLIDE_MS = 100;  // Einrasten: Gleiten an den Platz (spiel.md, 5.2)
const SEAM_MS = 380;          // Lichtlinie an der neuen Fuge
const FADE_MS = 700, SWEEP_MS = 1100; // Abschluss: Fugen ausblenden, Lichtlauf (spiel.md, 5.5)
// Zweiter Schatten beim Anheben: Versatz in Bildschirm-Pixeln, Weichheit in Tischeinheiten
const SHADOW_DX = 6, SHADOW_DY = 10, SHADOW_BLUR = 5;
// Tischhintergründe, wählbar im Menü
export const BACKGROUNDS = {
  filz: { table: '#2f3a36', tray: '#242c29', trayLine: 'rgba(255,255,255,0.10)', trayText: 'rgba(255,255,255,0.6)', frame: 'rgba(255,255,255,0.42)', frameFill: 'rgba(0,0,0,0.14)', sel: '#ffd36b' },
  holz: { table: '#5a3f2b', tray: '#46301f', trayLine: 'rgba(255,240,220,0.14)', trayText: 'rgba(255,240,220,0.7)', frame: 'rgba(255,240,220,0.50)', frameFill: 'rgba(0,0,0,0.16)', sel: '#ffe08a' },
  hell: { table: '#e9e4dc', tray: '#d9d2c7', trayLine: 'rgba(0,0,0,0.10)', trayText: 'rgba(0,0,0,0.65)', frame: 'rgba(60,50,40,0.45)', frameFill: 'rgba(0,0,0,0.06)', sel: '#1f5fbf' },
};
let COLORS = BACKGROUNDS.filz;

export class Drawer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.layer = null;        // Hintergrund-Ebene beim Ziehen
    this.pan = null;          // Ebene beim Verschieben: { canvas, x, y, zoom, m }, größer als der Bildschirm (spiel.md, 4.3)
    this.view = { x: 0, y: 0, zoom: 1 };
    this.trayScroll = 0;
    this.trayFilter = 'alle';
    this.trayOpen = false;    // aufgezogen: mehrere Reihen (spiel.md, 6.2)
    this.bowl = 0;            // gezeigte Schale, 0: Teile ohne Schale
    this.safe = { b: 0, r: 0 }; // Abstand zur Systemleiste unten und rechts
    this.fokus = null;        // { g, k, mask, rect }: gewählter Bereich (spiel.md, 6.5b)
    this.ghost = false;       // Bild im Rahmen
    this.glide = null;        // { map: Teil → [dx, dy], t0 }: Teile gleiten an den Platz
    this.seam = null;         // { g, path, t0 }: Lichtlinie an der neuen Fuge
    this.feier = null;        // { t0, still }: Abschluss, blendet die Fugen aus
    this.spin = new Map();    // Gruppe → { px, py, t0 }: Drehanimation 120 ms (spiel.md, 6.3)
    this.lift = null;         // { g, cx, cy } angehobene Gruppe
    this.sel = -1;            // mit der Tastatur gewählte Gruppe (spiel.md, 6.4)
    this.shadowAlpha = 0.32;  // Deckkraft des zweiten Schattens
  }

  setBackground(name) {
    this.bg = BACKGROUNDS[name] ? name : 'filz';
    COLORS = BACKGROUNDS[this.bg];
    this.canvas.parentElement?.style.setProperty('--tisch', COLORS.table);
    this.canvas.parentElement?.classList.toggle('tisch-hell', this.bg === 'hell');
    this.dropLayer();
    this.pan = null;
  }

  setPuzzle({ table, pieces, image, net }) {
    Object.assign(this, { table, pieces, image, net });
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    this.W = r.width; this.H = r.height;
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    this.portrait = this.H >= this.W;
    this.layout();
    this.layer = null;
    this.pan = null;
  }

  /** Teilt die Fläche in Tisch und Ablage. Offen nimmt die Ablage höchstens rund die Hälfte ein. */
  layout() {
    const { W, H, portrait, safe } = this;
    const fits = Math.floor(((portrait ? H : W) * 0.5 - (portrait ? BAR : 0)) / CELL);
    this.trayRows = this.trayOpen ? Math.max(2, Math.min(4, fits)) : 1;
    this.trayBar = this.trayOpen ? BAR : 0;
    const size = TRAY + (this.trayRows - 1) * CELL + (portrait ? this.trayBar + safe.b : safe.r);
    this.area = portrait ? { w: W, h: H - size } : { w: W - size, h: H };
    this.trayRect = portrait ? { x: 0, y: H - size, w: W, h: size } : { x: W - size, y: 0, w: size, h: H };
    this.dropLayer();
    this.pan = null;
  }

  // ---------- Ansicht ----------

  toTable(sx, sy) { return [sx / this.view.zoom + this.view.x, sy / this.view.zoom + this.view.y]; }
  toScreen(x, y) { return [(x - this.view.x) * this.view.zoom, (y - this.view.y) * this.view.zoom]; }

  /** Zeigt das Rechteck r (Tischkoordinaten) ganz, mit Rand. */
  fit(r, margin = 0.06) {
    // Oben liegt die Leiste: Diese Höhe (topInset) bleibt beim Einpassen frei.
    const top = this.topInset || 0, { w } = this.area, h = this.area.h - top;
    const z = Math.min(w / (r.w * (1 + 2 * margin)), h / (r.h * (1 + 2 * margin)));
    this.view.zoom = z;
    this.view.x = r.x + r.w / 2 - w / 2 / z;
    this.view.y = r.y + r.h / 2 - (top + h / 2) / z;
  }

  /** Zoomt um den Bildschirmpunkt (sx, sy). */
  zoomAt(sx, sy, factor, min, max) {
    const [x, y] = this.toTable(sx, sy);
    this.view.zoom = Math.max(min, Math.min(max, this.view.zoom * factor));
    this.view.x = x - sx / this.view.zoom;
    this.view.y = y - sy / this.view.zoom;
  }

  inTray(sx, sy) {
    const t = this.trayRect;
    return sx >= t.x && sy >= t.y && sx < t.x + t.w && sy < t.y + t.h;
  }

  // ---------- Ablage ----------

  trayItems() {
    const T = this.table, f = this.trayFilter, m = this.fokus?.mask, b = this.bowl;
    return T.tray.filter((p) => T.bowl[p] === b && (!m || m[p]) && (f === 'alle' || this.net.pieces[p].border === (f === 'rand')));
  }

  trayLength() { return Math.ceil(this.trayItems().length / this.trayRows) * CELL + 8; }

  /** Sichtbare Länge der Ablage in Laufrichtung. Im Querformat nimmt die Knopfzeile oben Platz weg. */
  trayLen() { return this.portrait ? this.trayRect.w : this.trayRect.h - this.trayBar; }

  /** Bildschirmpunkt der Mitte von Feld k. Felder füllen erst quer, dann längs. */
  cellCenter(k) {
    const R = this.trayRect, along = 4 + Math.floor(k / this.trayRows) * CELL + CELL / 2 - this.trayScroll;
    const across = 4 + (k % this.trayRows) * CELL + CELL / 2;
    return this.portrait ? [along, R.y + this.trayBar + across] : [R.x + across, this.trayBar + along];
  }

  /** Feld unter dem Bildschirmpunkt (auch hinter dem letzten Teil). Mit gap: Lücke, in die ein abgelegtes Teil kommt. */
  cellAt(sx, sy, gap = false) {
    const R = this.trayRect, bar = this.trayBar;
    const along = (this.portrait ? sx : sy - bar) + this.trayScroll - 4;
    const across = Math.max(0, Math.min(this.trayRows - 1, Math.floor(((this.portrait ? sy - R.y - bar : sx - R.x) - 4) / CELL)));
    const shift = gap && this.trayRows === 1 ? 0.5 : 0;
    return Math.floor(along / CELL + shift) * this.trayRows + across;
  }

  clampTrayScroll() {
    const len = this.trayLen();
    this.trayScroll = Math.max(0, Math.min(this.trayScroll, this.trayLength() - len));
  }

  /** Teil in der Ablage unter dem Bildschirmpunkt, sonst −1. */
  trayHit(sx, sy) {
    if (!this.inTray(sx, sy)) return -1;
    if ((this.portrait ? sy - this.trayRect.y : sy) < this.trayBar) return -1;
    const k = this.cellAt(sx, sy);
    const items = this.trayItems();
    return k >= 0 && k < items.length ? items[k] : -1;
  }

  // ---------- Trefferprüfung (spiel.md, 6.3) ----------

  /** Teil unter dem Tischpunkt (x, y), von oben nach unten. */
  hitAt(x, y) {
    const T = this.table;
    for (let o = T.order.length - 1; o >= 0; o--) {
      const g = T.order[o];
      const [px, py] = T.toPuzzle(g, x, y);
      for (const i of T.members.get(g)) {
        const P = this.pieces[i];
        if (!P) continue;
        const u = px - P.bx, v = py - P.by;
        if (u < 0 || v < 0 || u >= P.bw || v >= P.bh) continue;
        const mx = Math.floor((u / P.bw) * P.mw), my = Math.floor((v / P.bh) * P.mh);
        if (P.mask[my * P.mw + mx]) return { g, p: i };
      }
    }
    return null;
  }

  /** Wie hitAt, mit 12 CSS-px Umkreis als Hilfe für Finger. */
  /**
   * Treffer mit Toleranz tol in Bildschirm-px (spiel.md, 6.3): 12 px für die Maus, 20 px für Finger und Stift.
   * Prüft zwei Ringe (halbe und volle Toleranz), damit das nächste Teil gewinnt.
   */
  hit(sx, sy, tol = 12) {
    const [x, y] = this.toTable(sx, sy);
    const direct = this.hitAt(x, y);
    if (direct) return direct;
    for (const f of [0.5, 1]) {
      const r = (tol * f) / this.view.zoom;
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [0.7 * r, 0.7 * r], [-0.7 * r, 0.7 * r], [0.7 * r, -0.7 * r], [-0.7 * r, -0.7 * r]]) {
        const h = this.hitAt(x + dx, y + dy);
        if (h) return h;
      }
    }
    return null;
  }

  // ---------- Zeichnen ----------

  /** Zeichnet alles. Mit skip ohne diese Gruppe (für die Hintergrund-Ebene). */
  drawScene(ctx, skip = -1) {
    this.drawTable(ctx, skip);
    if (!this.whole && !this.feier) this.drawTray(ctx); // Fertig: nur noch das Bild
    if (this.hint && !this.whole) this.drawHint(ctx);
  }

  /** Tisch ohne Ablage und Tipp: Hintergrund, Rahmen, Gruppen, Bereich. */
  drawTable(ctx, skip = -1) {
    const { dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = COLORS.table;
    ctx.fillRect(0, 0, this.W, this.H);
    this.drawFrame(ctx);
    const T = this.table;
    if (this.whole && this.image) {
      // Fertig: Fugen ausblenden, das ganze Bild zeigen (spiel.md, 5.5)
      const F = this.net.frame, z = this.view.zoom;
      ctx.setTransform(dpr * z, 0, 0, dpr * z, -this.view.x * z * dpr, -this.view.y * z * dpr);
      ctx.save(); ctx.beginPath(); ctx.rect(F.x, F.y, F.w, F.h); ctx.clip();
      ctx.drawImage(this.image, 0, 0, this.net.w, this.net.h);
      ctx.restore();
    } else for (const g of T.order) if (g !== skip) this.drawGroup(ctx, g);
    if (this.feier) this.drawFeier(ctx);
    else if (!this.whole) { this.drawSeam(ctx); this.drawFokus(ctx); }
  }

  // ---------- Einrasten und Abschluss (spiel.md, 5.2 und 5.5) ----------

  /** true, solange Gleiten, Lichtlinie oder Abschluss laufen. Räumt Fertiges auf. */
  effects() {
    const now = performance.now();
    if (this.glide && now - this.glide.t0 >= GLIDE_MS) this.glide = null;
    if (this.seam && now - this.seam.t0 >= SEAM_MS) this.seam = null;
    if (this.feier && now - this.feier.t0 >= FADE_MS + SWEEP_MS) { this.feier = null; this.whole = true; }
    return !!(this.glide || this.seam || this.feier);
  }

  /** Rest des Gleitens: 1 am Anfang, 0 am Platz. */
  glideRest() {
    if (!this.glide) return 0;
    const k = Math.min(1, (performance.now() - this.glide.t0) / GLIDE_MS);
    return (1 - k) ** 2;
  }

  drawSeam(ctx) {
    const s = this.seam;
    if (!s || !this.table.members.has(s.g)) return;
    const a = Math.max(0, 1 - (performance.now() - s.t0) / SEAM_MS), z = this.view.zoom;
    ctx.save();
    this.groupTransform(ctx, s.g, null);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = 7 / z; ctx.strokeStyle = `rgba(255,226,150,${0.35 * a})`; ctx.stroke(s.path);
    ctx.lineWidth = 2.2 / z; ctx.strokeStyle = `rgba(255,250,232,${0.95 * a})`; ctx.stroke(s.path);
    ctx.restore();
  }

  /** Abschluss: Das ganze Bild blendet über die Teile, dann läuft ein Lichtstreifen darüber. */
  drawFeier(ctx) {
    const { dpr, view } = this, F = this.net.frame, z = view.zoom, t = performance.now() - this.feier.t0;
    ctx.save();
    ctx.setTransform(dpr * z, 0, 0, dpr * z, -view.x * z * dpr, -view.y * z * dpr);
    ctx.beginPath(); ctx.rect(F.x, F.y, F.w, F.h); ctx.clip();
    ctx.globalAlpha = Math.min(1, t / FADE_MS);
    ctx.drawImage(this.image, 0, 0, this.net.w, this.net.h);
    const k = (t - FADE_MS * 0.6) / SWEEP_MS;
    if (!this.feier.still && k > 0 && k < 1) {
      ctx.globalAlpha = 1;
      const b = F.w * 0.22, x = F.x - F.h * 0.4 - b + k * (F.w + F.h * 0.8 + 2 * b);
      const g = ctx.createLinearGradient(x - b, F.y, x + b, F.y + b * 0.8);
      g.addColorStop(0, 'rgba(255,246,220,0)'); g.addColorStop(0.5, 'rgba(255,246,220,0.42)'); g.addColorStop(1, 'rgba(255,246,220,0)');
      ctx.fillStyle = g;
      ctx.fillRect(F.x, F.y, F.w, F.h);
    }
    ctx.restore();
  }

  // ---------- Tipp (spiel.md, 6.5a) ----------

  /** Stärke des Leuchtens 0..1: pulsiert, außer bei reduzierter Bewegung. */
  hintAlpha() {
    const h = this.hint, now = performance.now();
    if (!h || now > h.until) return 0;
    const fade = Math.min(1, (h.until - now) / 400);
    return h.still ? fade : fade * (0.55 + 0.45 * Math.sin(((now - h.t0) / 1000) * 2 * Math.PI * 1.2));
  }

  hintPath(p) {
    this.hintPaths ??= new Map();
    if (!this.hintPaths.has(p)) this.hintPaths.set(p, new Path2D(piecePath(this.net, p)));
    return this.hintPaths.get(p);
  }

  drawHint(ctx) {
    const { dpr, view } = this, T = this.table, p = this.hint.p, z = view.zoom;
    const a = this.hintAlpha();
    if (a <= 0) return;
    const path = this.hintPath(p);
    ctx.save();
    // Platz im Rahmen: Umriss mit hellem Rand
    ctx.setTransform(dpr * z, 0, 0, dpr * z, -view.x * z * dpr, -view.y * z * dpr);
    ctx.fillStyle = `rgba(255,236,170,${0.22 * a})`;
    ctx.fill(path);
    ctx.lineWidth = 2.5 / z;
    ctx.strokeStyle = `rgba(255,236,170,${a})`;
    ctx.stroke(path);
    const g = T.group[p];
    if (!T.inTray[p]) {
      // Das Teil selbst: leuchtender Umriss in seiner Lage
      this.groupTransform(ctx, g, null);
      ctx.shadowColor = `rgba(255,220,120,${a})`;
      ctx.shadowBlur = 18 * dpr;
      ctx.lineWidth = 2.5 / z;
      ctx.stroke(path);
      ctx.shadowBlur = 0;
      if (T.rot[g]) {
        const [x, y] = T.toTable(g, T.cx[p], T.cy[p]);
        this.drawTurn(ctx, ...this.toScreen(x, y), a);
      }
    } else {
      const k = this.trayItems().indexOf(p);
      if (k >= 0) {
        const [cx, cy] = this.cellCenter(k);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineWidth = 3;
        ctx.strokeStyle = `rgba(255,236,170,${a})`;
        ctx.beginPath();
        ctx.roundRect(cx - CELL / 2 + 2, cy - CELL / 2 + 2, CELL - 4, CELL - 4, 12);
        ctx.stroke();
        if (T.rot[g]) this.drawTurn(ctx, cx, cy, a);
      }
    }
    ctx.restore();
  }

  /** Kleiner Pfeil im Uhrzeigersinn: Das Teil muss noch gedreht werden. */
  drawTurn(ctx, sx, sy, a) {
    const { dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = `rgba(0,0,0,${0.6 * a})`;
    ctx.strokeText('↻', sx + 26, sy - 26);
    ctx.fillStyle = `rgba(255,236,170,${a})`;
    ctx.fillText('↻', sx + 26, sy - 26);
  }

  /** Scrollt die Ablage so, dass Teil p in der Mitte steht. */
  scrollTrayTo(p) {
    const k = this.trayItems().indexOf(p);
    if (k < 0) return;
    this.trayScroll = 4 + Math.floor(k / this.trayRows) * CELL + CELL / 2 - this.trayLen() / 2;
    this.clampTrayScroll();
  }

  drawFrame(ctx) {
    const { dpr, view } = this, F = this.net.frame, z = view.zoom;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, -view.x * z * dpr, -view.y * z * dpr);
    ctx.fillStyle = COLORS.frameFill;
    ctx.fillRect(F.x, F.y, F.w, F.h);
    if (this.ghost && this.image) {
      ctx.save();
      ctx.globalAlpha = 0.15;
      ctx.beginPath(); ctx.rect(F.x, F.y, F.w, F.h); ctx.clip();
      ctx.drawImage(this.image, 0, 0, this.net.w, this.net.h);
      ctx.restore();
    }
    if (this.table.frame) {
      ctx.lineWidth = 1.5 / z;
      ctx.strokeStyle = COLORS.frame;
      ctx.strokeRect(F.x, F.y, F.w, F.h);
    }
  }

  /** Bereich: Rest des Rahmens abdunkeln, Bereich umranden. Liegt über den Teilen, damit er sichtbar bleibt. */
  drawFokus(ctx) {
    const R = this.fokus?.rect;
    if (!R) return;
    const { dpr, view } = this, F = this.net.frame, z = view.zoom;
    ctx.save();
    ctx.setTransform(dpr * z, 0, 0, dpr * z, -view.x * z * dpr, -view.y * z * dpr);
    ctx.beginPath();
    ctx.rect(F.x, F.y, F.w, F.h);
    ctx.rect(R.x + R.w, R.y, -R.w, R.h); // Gegenläufig: Loch im Pfad
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill('evenodd');
    ctx.lineWidth = 2.5 / z;
    ctx.setLineDash([10 / z, 6 / z]);
    ctx.strokeStyle = COLORS.sel;
    ctx.strokeRect(R.x, R.y, R.w, R.h);
    ctx.restore();
  }

  groupTransform(ctx, g, lifted) {
    const { dpr, view } = this, T = this.table, z = view.zoom;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, -view.x * z * dpr, -view.y * z * dpr);
    if (lifted) {
      // Größe 105 % um den Griffpunkt (spiel.md, 6.3)
      ctx.translate(lifted.cx, lifted.cy); ctx.scale(1.05, 1.05); ctx.translate(-lifted.cx, -lifted.cy);
    }
    const off = this.spinOffset(g);
    if (off) {
      // Neue Lage ist schon gesetzt; bis zum Ende der Animation um den Tipp-Punkt zurückdrehen
      const s = this.spin.get(g);
      ctx.translate(s.px, s.py); ctx.rotate((off * Math.PI) / 180); ctx.translate(-s.px, -s.py);
    }
    ctx.translate(T.gx[g], T.gy[g]);
    if (T.rot[g]) ctx.rotate((T.angle(g) * Math.PI) / 180);
  }

  /** Restwinkel der Drehanimation in Grad (negativ), 0 wenn keine läuft. */
  spinOffset(g) {
    const s = this.spin.get(g);
    if (!s) return 0;
    const k = (performance.now() - s.t0) / SPIN_MS;
    if (k >= 1) { this.spin.delete(g); return 0; }
    const e = 1 - (1 - k) ** 3;
    return -(1 - e) * this.table.rotStep;
  }

  drawGroup(ctx, g, lifted = null) {
    const T = this.table;
    const vx0 = this.view.x, vy0 = this.view.y;
    const vx1 = vx0 + this.area.w / this.view.zoom, vy1 = vy0 + this.area.h / this.view.zoom;
    this.groupTransform(ctx, g, lifted);
    const glide = this.glide?.map, rest = this.glideRest();
    const members = T.members.get(g);
    // Filter Rand/Innen wirkt auch auf lose Einzelteile auf dem Tisch: unpassende treten zurück (spiel.md, 6.2)
    const dim = !lifted && this.filteredOut(g, members);
    if (lifted) this.drawLiftShadow(ctx, g, members, vx0, vy0, vx1, vy1);
    if (dim) { ctx.save(); ctx.globalAlpha = 0.18; }
    for (const i of members) {
      const P = this.pieces[i];
      if (!P) continue;
      // Teile außerhalb des sichtbaren Bereichs nicht zeichnen
      const [x, y] = T.toTable(g, P.bx + P.bw / 2, P.by + P.bh / 2);
      const r = 0.75 * (P.bw + P.bh);
      if (x + r < vx0 || y + r < vy0 || x - r > vx1 || y - r > vy1) continue;
      const off = rest > 0 && glide.get(i);
      ctx.drawImage(P.bmp, P.bx + (off ? off[0] * rest : 0), P.by + (off ? off[1] * rest : 0), P.bw, P.bh);
    }
    if (dim) ctx.restore();
  }

  // ---------- Zweiter Schatten beim Anheben (spiel.md, 4.3 und 6.3) ----------

  /** Weiche Silhouette von Teil i, einmal erzeugt und dann zwischengespeichert. Kein shadowBlur zur Laufzeit. */
  shadowOf(i) {
    this.shadows ??= new Map();
    let s = this.shadows.get(i);
    if (s) return s;
    const P = this.pieces[i], bmp = P.bmp;
    // Ein Viertel der Auflösung reicht für einen weichen Schatten: schneller und wenig Speicher
    const k = Math.min(1, 24 / P.bw);                  // Schatten-Pixel je Tischeinheit
    const w = Math.max(4, Math.round(P.bw * k)), h = Math.max(4, Math.round(P.bh * k));
    const r = Math.max(2, Math.round(SHADOW_BLUR * k)); // Weichheit in Schatten-Pixeln
    const c = document.createElement('canvas');
    c.width = w + 2 * r; c.height = h + 2 * r;
    const x = c.getContext('2d');
    // Weich durch mehrfaches, versetztes Zeichnen: läuft in allen Browsern, auch ohne ctx.filter
    const steps = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
    for (const f of [1, 0.5]) for (const [dx, dy] of steps) {
      x.globalAlpha = 1 / 9;
      x.drawImage(bmp, r + dx * r * f, r + dy * r * f, w, h);
    }
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#000';
    x.fillRect(0, 0, c.width, c.height);
    s = { c, pad: r / k };
    this.shadows.set(i, s);
    return s;
  }

  /** Versetzter, weicher Schatten unter der angehobenen Gruppe. Der Versatz bleibt am Bildschirm gleich, auch bei Drehung. */
  drawLiftShadow(ctx, g, members, vx0, vy0, vx1, vy1) {
    const T = this.table, z = this.view.zoom * 1.05;
    const a = -((T.angle(g) + this.spinOffset(g)) * Math.PI) / 180;
    const sx = SHADOW_DX / z, sy = SHADOW_DY / z;
    const ox = sx * Math.cos(a) - sy * Math.sin(a), oy = sx * Math.sin(a) + sy * Math.cos(a);
    ctx.save();
    if (!(this.shadowAlpha > 0)) return;
    ctx.globalAlpha = this.shadowAlpha;
    for (const i of members) {
      const P = this.pieces[i];
      if (!P) continue;
      // Innere Teile: Ihr Schatten läge ganz unter den Nachbarn der Gruppe. Nur Randteile zeichnen.
      if (members.length > 1 && T.nb[i].length === 4 && T.nb[i].every((q) => T.group[q] === g)) continue;
      const [x, y] = T.toTable(g, P.bx + P.bw / 2, P.by + P.bh / 2);
      const r = 0.75 * (P.bw + P.bh) + 20 / z;
      if (x + r < vx0 || y + r < vy0 || x - r > vx1 || y - r > vy1) continue;
      const s = this.shadowOf(i);
      ctx.drawImage(s.c, P.bx - s.pad + ox, P.by - s.pad + oy, P.bw + 2 * s.pad, P.bh + 2 * s.pad);
    }
    ctx.restore();
  }

  // ---------- Auswahl mit der Tastatur (spiel.md, 6.4) ----------

  drawSel(ctx) {
    const T = this.table, g = this.sel;
    if (g == null || g < 0 || !T.members.has(g)) return;
    const z = this.view.zoom;
    ctx.save();
    this.groupTransform(ctx, g, this.lift?.g === g ? this.lift : null);
    ctx.lineWidth = 3 / z;
    ctx.setLineDash([8 / z, 5 / z]);
    ctx.strokeStyle = COLORS.sel;
    for (const p of T.members.get(g)) ctx.stroke(this.hintPath(p));
    ctx.restore();
  }

  /** true, wenn g ein loses Einzelteil ist, das nicht zum Filter passt. Gruppen und Teile im Rahmen bleiben sichtbar. */
  filteredOut(g, members = this.table.members.get(g)) {
    const f = this.trayFilter, m = this.fokus?.mask;
    if ((f === 'alle' && !m) || members.length !== 1 || this.table.locked[g]) return false;
    const p = members[0];
    return (m && !m[p]) || (f !== 'alle' && this.net.pieces[p].border !== (f === 'rand'));
  }

  drawTray(ctx) {
    const { dpr } = this, R = this.trayRect, T = this.table;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = COLORS.tray;
    ctx.fillRect(R.x, R.y, R.w, R.h);
    ctx.fillStyle = COLORS.trayLine;
    if (this.portrait) ctx.fillRect(R.x, R.y, R.w, 1); else ctx.fillRect(R.x, R.y, 1, R.h);
    ctx.imageSmoothingQuality = 'medium'; // Teile sind hier stark verkleinert: ohne Zwischenstufen werden die Kanten treppig
    const items = this.trayItems();
    const k0 = Math.max(0, Math.floor((this.trayScroll - 4) / CELL)) * this.trayRows;
    const k1 = Math.min(items.length, (Math.ceil((this.trayScroll + this.trayLen()) / CELL) + 1) * this.trayRows);
    ctx.save();
    ctx.beginPath(); ctx.rect(R.x, R.y + this.trayBar, R.w, R.h - this.trayBar); ctx.clip();
    if (!items.length && this.trayText) {
      ctx.fillStyle = COLORS.trayText; ctx.font = '15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(this.trayText, R.x + R.w / 2, R.y + this.trayBar + (R.h - this.trayBar) / 2, R.w - 16);
    }
    for (let k = k0; k < k1; k++) {
      const p = items[k];
      const P = this.pieces[p];
      if (!P) continue;
      const [cx, cy] = this.cellCenter(k);
      const s = (CELL * 0.9) / Math.max(P.bw, P.bh);
      ctx.setTransform(dpr * s, 0, 0, dpr * s, cx * dpr, cy * dpr);
      const g = T.group[p];
      const a = T.angle(g) + this.spinOffset(g);
      if (a) ctx.rotate((a * Math.PI) / 180);
      ctx.drawImage(P.bmp, -P.bw / 2, -P.bh / 2, P.bw, P.bh);
    }
    ctx.restore();
    ctx.imageSmoothingQuality = 'low';
  }

  /** Volles Zeichnen ohne Ebene. */
  draw() {
    this.pan = null;
    this.drawScene(this.ctx, this.lift ? this.lift.g : -1);
    if (this.lift) this.drawGroup(this.ctx, this.lift.g, this.lift);
    if (this.sel >= 0) this.drawSel(this.ctx);
  }

  /** Beim Ziehen: Ebene einmal bauen, dann nur Ebene plus gezogene Gruppe (spiel.md, 4.3). */
  drawDrag() {
    const g = this.lift.g;
    if (!this.layer || this.layerFor !== g) {
      this.layer ??= document.createElement('canvas');
      this.layer.width = this.canvas.width; this.layer.height = this.canvas.height;
      this.drawScene(this.layer.getContext('2d'), g);
      this.layerFor = g;
    }
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.layer, 0, 0);
    this.drawGroup(ctx, g, this.lift);
  }

  /**
   * Beim Verschieben der Ansicht (spiel.md, 4.3): Der Tisch liegt als Ebene mit Rand M vor.
   * Jedes Bild kopiert nur den passenden Ausschnitt. Neu gezeichnet wird erst, wenn der Rand nicht mehr reicht.
   */
  drawPan() {
    const { dpr, view } = this, z = view.zoom;
    let P = this.pan;
    const off = () => [(view.x - P.x) * z + P.m, (view.y - P.y) * z + P.m];
    if (P) {
      const [ox, oy] = off();
      if (P.zoom !== z || ox < 0 || oy < 0 || ox > 2 * P.m || oy > 2 * P.m) P = null;
    }
    if (!P) {
      const m = Math.round(Math.max(this.W, this.H) * 0.3);
      const canvas = this.pan?.canvas || document.createElement('canvas');
      const W = this.W + 2 * m, H = this.H + 2 * m;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      P = { canvas, x: view.x, y: view.y, zoom: z, m };
      // Größere Fläche: Ansicht, Maße und Sichtbereich vorübergehend um den Rand erweitern
      const keep = { W: this.W, H: this.H, area: this.area, view: this.view };
      this.view = { ...view, x: view.x - m / z, y: view.y - m / z };
      this.W = W; this.H = H; this.area = { w: this.area.w + 2 * m, h: this.area.h + 2 * m };
      try { this.drawTable(canvas.getContext('2d')); } finally { Object.assign(this, keep); }
      this.pan = P;
    }
    const [ox, oy] = off();
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(P.canvas, Math.round(ox * dpr), Math.round(oy * dpr), this.canvas.width, this.canvas.height, 0, 0, this.canvas.width, this.canvas.height);
    if (!this.whole && !this.feier) this.drawTray(ctx);
    if (this.hint && !this.whole) this.drawHint(ctx);
    if (this.sel >= 0) this.drawSel(ctx);
  }

  dropLayer() { this.layerFor = -1; }
}
