// Tisch-Bildschirm: Gesten, Leiste, Anzeige (spiel.md, 6.2 bis 6.6).
import { Drawer, GLIDE_MS } from '../render/draw.js';
import { snapshot, glideOf, newSeams, edgesPath } from '../table/seam.js';
import { t } from '../i18n/i18n.js';
import { settings } from '../store/settings.js';
import { hint, placeOf } from '../table/hint.js';
import { unlock, play } from './sound.js';
import { gridSize, regionMask, regionRect } from '../table/region.js';
import { diagDrawTimer } from './diag.js';

const TAP_MS = 250, TAP_PX = 8, EDGE = 36;
const FEIER_MS = 2000; // so lange steht das fertige Bild allein (spiel.md, 5.5)
const reduceMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function formatTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const pad = (x) => String(x).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export class TableView {
  /**
   * @param root Element für den Bildschirm
   * @param o { table, net, pieces, image, ms, view, onSave(), onSaveNow(), onSolved(), onDone(), onMenu(), onHint() }
   */
  constructor(root, o) {
    this.o = o;
    this.table = o.table;
    this.ms = o.ms || 0;
    root.innerHTML = `
      <div class="tisch">
        <canvas class="tisch-canvas" tabindex="0" aria-label="${t('app.title')}" aria-describedby="kb-hilfe"></canvas>
        <p class="live" id="kb-hilfe">${t('tisch.kb.help')}</p>
        <button class="hud" type="button" aria-label="${t('tisch.hud')}"></button>
        <div class="leiste" role="toolbar">
          <button type="button" data-act="menu" aria-label="${t('tisch.menu')}">☰</button>
          <button type="button" data-act="preview" class="vorschau" aria-label="${t('tisch.preview')}"><canvas width="96" height="96"></canvas></button>
          <span class="filter" role="group">
            <button type="button" data-filter="alle" aria-pressed="true">${t('tisch.filter.alle')}</button>
            <button type="button" data-filter="rand">${t('tisch.filter.rand')}</button>
            <button type="button" data-filter="innen">${t('tisch.filter.innen')}</button>
          </span>
          <button type="button" data-act="hint" class="tipp" aria-label="${t('tisch.hint')}" title="${t('tisch.hint')} (H)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.8.6 1.1 1.4 1.1 2.2h5c0-.8.3-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg></button>
          <button type="button" data-act="lock" class="schloss" aria-pressed="false" aria-label="${t('tisch.lock')}" title="${t('tisch.lock')}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path class="buegel" d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></button>
          <button type="button" data-act="fokus-aus" class="bereich" hidden></button>
          <button type="button" data-act="tidy" class="aufraeumen" title="${t('tisch.tidy')}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="5" height="5" rx="1"/><rect x="10" y="4" width="5" height="5" rx="1"/><rect x="3" y="11" width="5" height="5" rx="1"/><path d="M14 13l4 4M18 13v4h-4"/></svg><span>${t('tisch.tidy')}</span></button>
          <button type="button" data-act="fit" aria-label="${t('tisch.fit')}">⤢</button>
        </div>
        <div class="gross" hidden><div class="bild"><canvas></canvas><div class="raster" role="group" aria-label="${t('tisch.fokus.title')}"></div></div>
          <p class="gross-text">${t('tisch.fokus.help')}</p>
          <div class="gross-knoepfe"><button type="button" class="knopf leise" data-act="fokus-ganz" hidden>${t('tisch.fokus.all')}</button><button type="button" class="knopf" data-act="gross-zu">${t('tisch.fokus.close')}</button></div></div>
        <div class="live" aria-live="polite"></div>
      </div>`;
    this.root = root.firstElementChild;
    this.canvas = this.root.querySelector('.tisch-canvas');
    this.hud = this.root.querySelector('.hud');
    this.live = this.root.querySelector('.live[aria-live]');
    this.dr = new Drawer(this.canvas);
    this.dr.setPuzzle(o);
    this.dr.setBackground(settings.get().bg || 'filz');
    this.dr.ghost = settings.get().ghost ?? o.net.n <= 49;
    this.pointers = new Map();
    this.mode = null;
    this.dirty = true;
    this.hudHidden = !!settings.get().hudHidden;
    if (o.net.extras.randVerborgen) this.root.querySelector('.filter').hidden = true;

    const { fokus, ...v } = o.view || {};
    this.lockOn = settings.get().lock === true;
    this.drawTime = diagDrawTimer();
    this.fokus0 = fokus;
    this.setupPreview();
    this.bind();
    this.resize();
    if (o.view) Object.assign(this.dr.view, v);
    else this.fitStart();
    this.clampView();
    this.lastTick = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
    this.updateBar();
    this.updateHud();
  }

  // ---------- Ansicht ----------

  d() { return this.table.d; }

  contentRect() {
    const T = this.table, F = this.o.net.frame;
    let x0 = F.x, y0 = F.y, x1 = F.x + F.w, y1 = F.y + F.h;
    for (const g of T.order)
      for (const i of T.members.get(g)) {
        const [x, y] = T.toTable(g, T.cx[i], T.cy[i]);
        const r = this.d() * 0.8;
        x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r);
      }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /** Zeigt Rahmen und Teile so groß wie möglich. Rand 2 % je Seite: Der Rahmen füllt im Hochformat die Breite. */
  fitStart() { this.dr.fit(this.contentRect(), 0.02); }
  fitAll() { this.fitStart(); this.clampView(); this.dirty = true; }

  zoomLimits() {
    const r = this.contentRect(), a = this.dr.area;
    const min = 0.5 * Math.min(a.w / r.w, a.h / r.h);
    const max = Math.max(min * 2, Math.min(a.w, a.h) / 3 / this.d());
    return [min, max];
  }

  clampView() {
    const [min, max] = this.zoomLimits();
    const v = this.dr.view;
    v.zoom = Math.max(min, Math.min(max, v.zoom));
    // Der Tisch darf nicht ganz aus dem Bild rutschen.
    const r = this.contentRect(), a = this.dr.area, m = 60 / v.zoom;
    v.x = Math.max(r.x - a.w / v.zoom + m, Math.min(r.x + r.w - m, v.x));
    v.y = Math.max(r.y - a.h / v.zoom + m, Math.min(r.y + r.h - m, v.y));
  }

  resize() {
    this.dr.resize();
    const bar = this.root.querySelector('.leiste').getBoundingClientRect();
    this.dr.topInset = bar.bottom - this.canvas.getBoundingClientRect().top + 4;
    this.root.classList.toggle('hoch', this.dr.portrait);
    // Schmale Handys: Anzeige zweizeilig, damit die Leiste Platz hat (spiel.md, 6.6)
    this.schmal = this.dr.portrait && this.dr.W < 440;
    this.root.classList.toggle('schmal', this.schmal);
    if (this.hud) this.updateHud();
    this.dr.clampTrayScroll();
    this.dirty = true;
  }

  // ---------- Vorschau ----------

  setupPreview() {
    const { image, net } = this.o;
    const small = this.root.querySelector('.vorschau canvas');
    const g = small.getContext('2d');
    const s = Math.min(96 / net.w, 96 / net.h);
    g.drawImage(image, (96 - net.w * s) / 2, (96 - net.h * s) / 2, net.w * s, net.h * s);
    const big = this.root.querySelector('.gross');
    const raster = big.querySelector('.raster');
    const G = gridSize(this.table.n);
    raster.style.gridTemplateColumns = `repeat(${G}, 1fr)`;
    raster.innerHTML = Array.from({ length: G * G }, (_, k) => `<button type="button" data-k="${k}" aria-label="${t('tisch.fokus.cell', { k: k + 1, n: G * G })}"><span></span></button>`).join('');
    const show = (on) => {
      if (on) {
        const c = big.querySelector('canvas');
        const k = Math.min((innerWidth * 0.9) / net.w, (innerHeight * 0.68) / net.h);
        c.width = Math.round(net.w * k); c.height = Math.round(net.h * k);
        c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
        const cur = this.dr.fokus?.k ?? -1;
        for (const b of raster.children) b.setAttribute('aria-pressed', String(+b.dataset.k === cur));
        big.querySelector('[data-act=fokus-ganz]').hidden = cur < 0;
        this.paused = true;
      } else { this.paused = false; this.lastTick = performance.now(); }
      big.hidden = !on;
      if (on && !held) (raster.querySelector('[aria-pressed=true]') || raster.firstElementChild).focus();
    };
    this.showBig = show;
    const btn = this.root.querySelector('.vorschau');
    // Bild groß zeigen, solange der Finger liegt (spiel.md, 6.3); Klick schaltet um.
    let timer = 0, held = false;
    btn.addEventListener('pointerdown', () => { timer = setTimeout(() => { held = true; show(true); }, 300); });
    const end = () => { clearTimeout(timer); if (held) { held = false; show(false); } };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointerleave', end);
    btn.addEventListener('click', () => { if (!held) show(big.hidden); });
    big.addEventListener('click', (e) => {
      const cell = e.target.closest('[data-k]');
      if (cell) this.setFokus(+cell.dataset.k);
      else if (e.target.closest('[data-act=fokus-ganz]')) this.setFokus(null);
      else if (e.target.closest('.bild')) return; // Bild selbst: offen lassen
      show(false);
    });
    big.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); show(false); btn.focus(); } });
    const f0 = this.fokus0;
    if (f0 && f0.g === G && f0.k >= 0 && f0.k < G * G) this.setFokus(f0.k, false, false);
  }

  // ---------- Ereignisse ----------

  bind() {
    const c = this.canvas;
    this.on = [];
    const add = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); this.on.push([el, ev, fn, opt]); };
    add(c, 'pointerdown', (e) => this.down(e));
    add(c, 'pointermove', (e) => this.move(e));
    add(c, 'pointerup', (e) => this.up(e));
    add(c, 'pointercancel', (e) => this.up(e, true));
    add(c, 'wheel', (e) => this.wheel(e), { passive: false });
    add(c, 'dblclick', (e) => { if (!this.dr.hit(...this.pos(e)) && !this.dr.inTray(...this.pos(e))) this.fitAll(); });
    add(c, 'contextmenu', (e) => e.preventDefault());
    add(globalThis, 'resize', () => this.resize());
    add(document, 'keydown', (e) => {
      if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey && !this.paused && !this.finished
        && !e.target.closest?.('input, textarea, select, .ueberlage')) this.showHint();
    });
    add(this.canvas, 'keydown', (e) => this.key(e));
    add(this.canvas, 'blur', () => { if (!this.root.contains(document.activeElement)) this.kbDrop(); });
    add(document, 'visibilitychange', () => { if (document.hidden) this.o.onSaveNow(); // Das System kann die Seite jetzt beenden
      this.lastTick = performance.now(); });
    add(this.hud, 'click', () => { this.hudHidden = !this.hudHidden; settings.set({ hudHidden: this.hudHidden }); this.updateHud(); });
    this.root.querySelector('.leiste').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.filter) this.setFilter(b.dataset.filter); else if (b.dataset.act === 'tidy') { this.table.tidy(); this.dirty = true; this.o.onSave(); }
      else if (b.dataset.act === 'fit') this.fitAll();
      else if (b.dataset.act === 'menu') this.o.onMenu();
      else if (b.dataset.act === 'hint') this.showHint();
      else if (b.dataset.act === 'lock') this.setLock(!this.lockOn);
      else if (b.dataset.act === 'fokus-aus') this.setFokus(null);
    });
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.contactTimer);
    if (this.uncounted) { this.uncounted = false; this.o.onSolved(); } // Tisch verlassen, während das letzte Teil noch gleitet
    clearTimeout(this.feierTimer);
    for (const [el, ev, fn, opt] of this.on) el.removeEventListener(ev, fn, opt);
  }

  pos(e) {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  down(e) {
    if (this.feierTimer && performance.now() - this.feierT0 > 600) this.endFeier(); // Tippen überspringt die Pause
    unlock(); // Ton erst nach einer Geste erlaubt
    this.anim = null; // Finger auf dem Tisch beendet ein Schwenken des Tipps
    if (this.dr.sel >= 0) { this.kbDrop(); this.select(-1, false); } // Zeiger beendet die Auswahl mit der Tastatur
    this.canvas.setPointerCapture?.(e.pointerId);
    const [x, y] = this.pos(e);
    this.pointers.set(e.pointerId, { x, y, x0: x, y0: y, t0: performance.now() });
    if (this.pointers.size === 2 && this.mode !== 'drag') {
      // Zwei Finger: zoomen und verschieben
      this.endLift();
      const [a, b] = [...this.pointers.values()];
      this.mode = 'pinch';
      this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      return;
    }
    if (this.pointers.size > 1) return;
    this.pid = e.pointerId;
    if (this.dr.inTray(x, y)) {
      const p = this.dr.trayHit(x, y);
      if (p >= 0) this.touched = { p, at: performance.now() };
      this.mode = 'tray';
      this.trayPiece = p;
      this.trayScroll0 = this.dr.trayScroll;
      return;
    }
    const h = this.dr.hit(x, y, e.pointerType === 'mouse' ? 12 : 20);
    if (h && !this.table.locked[h.g]) {
      this.touched = { p: h.p, at: performance.now() };
      this.mode = 'press';
      this.hitG = h.g;
    } else if (this.lockOn || this.dr.fokus) {
      this.mode = 'idle'; // Sperre oder Bereich: ein Finger verschiebt die Ansicht nicht (spiel.md, 6.5b)
    } else if (h) {
      this.mode = 'press-fixed'; // feste Gruppe: Tippen holt nichts, Ziehen verschiebt den Tisch
    } else this.mode = 'pan';
    this.view0 = { ...this.dr.view };
  }

  move(e) {
    const P = this.pointers.get(e.pointerId);
    if (!P) return;
    const [x, y] = this.pos(e);
    const dx = x - P.x, dy = y - P.y;
    P.x = x; P.y = y;
    const far = Math.hypot(x - P.x0, y - P.y0) > TAP_PX;
    const z = this.dr.view.zoom;

    if (this.mode === 'pinch') {
      const [a, b] = [...this.pointers.values()];
      if (!b) return;
      const dist = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const [lo, hi] = this.zoomLimits();
      this.dr.view.x -= (mx - this.pinch.mx) / z;
      this.dr.view.y -= (my - this.pinch.my) / z;
      this.dr.zoomAt(mx, my, dist / this.pinch.dist, lo, hi);
      this.pinch = { dist, mx, my };
      this.clampView();
      this.dirty = true;
      return;
    }
    if (e.pointerId !== this.pid) return;

    if (this.mode === 'tray') {
      const along = this.dr.portrait ? x - P.x0 : y - P.y0;
      const across = this.dr.portrait ? P.y0 - y : P.x0 - x; // Richtung Tisch
      if (Math.abs(along) > TAP_PX && Math.abs(along) >= Math.abs(across)) this.mode = 'tray-scroll';
      else if (across > TAP_PX && this.trayPiece >= 0) {
        // Teil aus der Ablage auf den Tisch ziehen
        const [tx, ty] = this.dr.toTable(x, y);
        this.table.takeFromTray(this.trayPiece, tx, ty);
        this.dr.clampTrayScroll();
        this.startDrag(this.table.group[this.trayPiece], x, y);
        this.edge = this.edgeVector(x, y);
        return; // Das Teil liegt schon unter dem Zeiger
      }
    }
    if (this.mode === 'tray-scroll') {
      this.dr.trayScroll = this.trayScroll0 - (this.dr.portrait ? x - P.x0 : y - P.y0);
      this.dr.clampTrayScroll();
      this.dirty = true;
      return;
    }
    if (this.mode === 'press' && far) this.startDrag(this.hitG, x, y);
    if ((this.mode === 'press-fixed' && far)) this.mode = 'pan';
    if (this.mode === 'drag') {
      this.table.move(this.dragG, dx / z, dy / z);
      const [tx, ty] = this.dr.toTable(x, y);
      this.dr.lift.cx = tx; this.dr.lift.cy = ty;
      this.edge = this.edgeVector(x, y);
      this.dirty = true;
      return;
    }
    if (this.mode === 'pan') {
      this.dr.view.x -= dx / z;
      this.dr.view.y -= dy / z;
      this.clampView();
      this.dirty = true;
    }
  }

  up(e, cancel = false) {
    const P = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (!P) return;
    if (this.mode === 'pinch') { if (this.pointers.size === 0) this.mode = null; return; }
    if (e.pointerId !== this.pid) return;
    const tap = !cancel && performance.now() - P.t0 < TAP_MS && Math.hypot(P.x - P.x0, P.y - P.y0) <= TAP_PX;

    if (this.mode === 'drag') this.finishDrag(P.x, P.y);
    else if (this.mode === 'press' && tap) {
      const g = this.hitG;
      const [tx, ty] = this.dr.toTable(P.x, P.y);
      if (this.table.drehen && this.table.rotate(g, tx, ty)) {
        if (!reduceMotion()) this.dr.spin.set(g, { px: tx, py: ty, t0: performance.now() });
        play('turn');
        this.table.toTop(g);
        this.afterDrop(g);
      } else this.table.toTop(g);
      this.dirty = true;
    } else if (this.mode === 'tray' && tap && this.trayPiece >= 0 && this.table.drehen) {
      // Tippen auf ein Teil in der Ablage dreht es
      const p = this.trayPiece;
      this.table.rot[p] = (this.table.rot[p] + 1) % this.table.steps;
      if (!reduceMotion()) this.dr.spin.set(this.table.group[p], { px: 0, py: 0, t0: performance.now() });
      play('turn');
      this.dirty = true;
      this.o.onSave();
    }
    this.mode = null;
    this.edge = null;
    this.edgeSince = 0;
  }

  wheel(e) {
    e.preventDefault();
    const [x, y] = this.pos(e);
    if (this.dr.inTray(x, y)) {
      this.dr.trayScroll += e.deltaY + e.deltaX;
      this.dr.clampTrayScroll();
    } else {
      const [lo, hi] = this.zoomLimits();
      this.dr.zoomAt(x, y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), lo, hi);
      this.clampView();
    }
    this.dirty = true;
  }

  // ---------- Ziehen ----------

  startDrag(g, x, y) {
    this.mode = 'drag';
    play('lift');
    this.dr.hint = null; // Beim Ziehen stört das Leuchten; die Ebene würde es sonst festhalten
    this.dragG = g;
    this.table.toTop(g);
    const [tx, ty] = this.dr.toTable(x, y);
    this.dr.lift = { g, cx: tx, cy: ty };
    this.dr.dropLayer();
    this.dirty = true;
  }

  endLift() {
    if (this.mode === 'drag') this.finishDrag(null, null);
  }

  finishDrag(x, y) {
    const g = this.dragG;
    this.dr.lift = null;
    this.dr.dropLayer();
    this.mode = null;
    // Auf die Ablage gezogen: zurücklegen, wenn es ein loses Einzelteil ist
    if (x !== null && this.dr.inTray(x, y) && this.table.members.get(g)?.length === 1) {
      const along = (this.dr.portrait ? x : y) + this.dr.trayScroll;
      const items = this.dr.trayItems();
      const k = Math.max(0, Math.min(items.length, Math.round((along - 4) / 84)));
      const at = k < items.length ? this.table.tray.indexOf(items[k]) : this.table.tray.length;
      this.table.putInTray(g, at);
      this.dirty = true;
      this.o.onSave();
      return;
    }
    this.afterDrop(g);
  }

  afterDrop(g) {
    this.contact?.(); // Ein Einrasten davor läuft noch: jetzt abschließen
    const before = snapshot(this.table);
    const r = this.table.drop(g, this.dr.view.zoom);
    this.lastDrop = r;
    this.dirty = true;
    this.updateHud();
    this.o.onSave();
    if (!r.snapped && !r.framed) return;
    if (r.done) this.finished = this.uncounted = true; // Der Stand gilt sofort, nur das Bild gleitet nach
    const path = new Path2D(edgesPath(newSeams(this.table, r.group, before)));
    // Im Kontaktmoment: Lichtlinie, Klang und Vibration zusammen (spiel.md, 5.2)
    this.contact = () => {
      this.contact = null;
      clearTimeout(this.contactTimer);
      this.dr.glide = null;
      this.dr.seam = { g: r.group, path, t0: performance.now() };
      this.dirty = true;
      // Tiefer Ton, wenn das Teil danach fest im Rahmen liegt (auch über einen Nachbarn)
      if (!r.done) play(r.framed || this.table.locked[r.group] ? 'frame' : 'snap');
      if (settings.get().vibrate !== false) navigator.vibrate?.(10);
      this.live.textContent = t('tisch.live.snap', { k: this.table.placed(), n: this.table.n });
      if (r.done) this.finish();
    };
    const map = reduceMotion() ? null : glideOf(this.table, r.group, before);
    if (!map?.size) { this.contact(); return; }
    this.dr.glide = { map, t0: performance.now() };
    this.contactTimer = setTimeout(() => this.contact?.(), GLIDE_MS);
  }

  /** Fertig: Gruppe in den Rahmen schieben (spiel.md, 5.5). */
  finish() {
    const T = this.table;
    const [g] = T.members.keys();
    const x0 = T.gx[g], y0 = T.gy[g];
    T.rot[g] = 0;
    this.dr.sel = -1; this.dr.lift = null;
    const t0 = performance.now(), dur = reduceMotion() || T.locked[g] ? 0 : 400;
    this.finished = true;
    const step = () => {
      const k = dur ? Math.min(1, (performance.now() - t0) / dur) : 1;
      const e = 1 - (1 - k) * (1 - k);
      T.gx[g] = x0 * (1 - e); T.gy[g] = y0 * (1 - e);
      this.dirty = true;
      if (k < 1) requestAnimationFrame(step);
      else {
        T.settle();
        this.updateHud();
        this.uncounted = false;
        this.o.onSolved(); // zählt und speichert sofort, auch wenn jemand vor der Karte geht
        this.startFeier();
      }
    };
    step();
  }

  /** Abschluss: rund zwei Sekunden nur das fertige Bild, danach die Karte (spiel.md, 5.5). */
  startFeier() {
    const dr = this.dr, still = reduceMotion();
    dr.hint = null; dr.fokus = null; dr.seam = null;
    this.updateBar();
    this.root.classList.add('feier');
    const to = this.fitTarget(this.o.net.frame, 0.02);
    if (still) Object.assign(dr.view, to);
    else this.anim = { from: { ...dr.view }, to, t0: performance.now(), dur: 500 };
    this.feierT0 = performance.now();
    dr.feier = { t0: this.feierT0, still };
    this.dirty = true;
    play('done');
    if (settings.get().vibrate !== false) navigator.vibrate?.([30, 50, 30, 50, 120]);
    this.feierTimer = setTimeout(() => this.endFeier(), FEIER_MS);
  }

  /** Rückt das fertige Bild in den Platz neben der Karte (card: ihr Element, null: wieder ganze Fläche). */
  showBeside(card) {
    const dr = this.dr, area = dr.area, c = card?.getBoundingClientRect(), r = this.canvas.getBoundingClientRect();
    if (c) dr.area = dr.portrait ? { w: dr.W, h: c.top - r.top - 4 } : { w: c.left - r.left - 4, h: dr.H };
    else dr.area = { w: dr.W, h: dr.H };
    const to = this.fitTarget(this.o.net.frame, 0.02);
    dr.area = area;
    if (reduceMotion()) Object.assign(dr.view, to);
    else this.anim = { from: { ...dr.view }, to, t0: performance.now(), dur: 300 };
    this.dirty = true;
  }

  endFeier() {
    if (!this.feierTimer) return;
    clearTimeout(this.feierTimer);
    this.feierTimer = 0;
    this.dr.feier = null; this.dr.whole = true;
    this.root.classList.remove('feier');
    this.dirty = true;
    this.o.onDone();
  }

  edgeVector(x, y) {
    const a = this.dr.area;
    if (x > a.w || y > a.h) return null; // über der Ablage nicht schieben
    const vx = x < EDGE ? -1 : x > a.w - EDGE ? 1 : 0;
    const vy = y < EDGE ? -1 : y > a.h - EDGE ? 1 : 0;
    if (!vx && !vy) { this.edgeSince = 0; return null; }
    // Erst nach 300 ms am Rand schieben: Wer nur durch die Randzone zieht (etwa aus der Ablage), schiebt nicht.
    this.edgeSince ||= performance.now();
    return [vx, vy];
  }

  // ---------- Tipp (spiel.md, 6.5a) ----------

  showHint() {
    const T = this.table, net = this.o.net, dr = this.dr;
    if (this.finished || this.mode === 'drag') return;
    const now = performance.now();
    const focus = this.touched && now - this.touched.at < 10000 ? this.touched.p : -1;
    const a = dr.area, top = dr.topInset || 0, v = dr.view;
    const center = dr.toTable(a.w / 2, (top + a.h) / 2);
    const p = hint(T, net, { filter: dr.trayFilter, focus, center, region: dr.fokus?.mask });
    if (p < 0) { this.live.textContent = t('tisch.hint.none'); return; }
    this.touched = null;
    const still = reduceMotion();
    dr.hint = { p, t0: now, until: now + 2500, still };
    // Teil in der Ablage: Filter passend stellen und hinscrollen
    if (T.inTray[p]) {
      if (!dr.trayItems().includes(p)) this.setFilter('alle');
      if (!dr.trayItems().includes(p)) this.setFokus(null); // Bereich ist fertig: Tipp zeigt ein Teil von woanders
      dr.scrollTrayTo(p);
    }
    // Platz und Teil sichtbar machen: sanft schwenken, Zoom nur wenn nötig
    const P = net.pieces[p], d = this.d() * 0.6;
    let x0 = P.cx - d, y0 = P.cy - d, x1 = P.cx + d, y1 = P.cy + d;
    if (!T.inTray[p]) {
      const [x, y] = T.toTable(T.group[p], T.cx[p], T.cy[p]);
      x0 = Math.min(x0, x - d); y0 = Math.min(y0, y - d); x1 = Math.max(x1, x + d); y1 = Math.max(y1, y + d);
    }
    const [vx0, vy0] = dr.toTable(0, top), [vx1, vy1] = dr.toTable(a.w, a.h);
    if (x0 < vx0 || y0 < vy0 || x1 > vx1 || y1 > vy1) {
      const from = { ...v };
      const need = Math.min(a.w / ((x1 - x0) * 1.15), (a.h - top) / ((y1 - y0) * 1.15));
      const zoom = Math.min(v.zoom, need);
      const to = { zoom, x: (x0 + x1) / 2 - a.w / 2 / zoom, y: (y0 + y1) / 2 - (top + (a.h - top) / 2) / zoom };
      if (still) Object.assign(v, to);
      else this.anim = { from, to, t0: now, dur: 450 };
    }
    const { r, c } = placeOf(net, p);
    this.live.textContent = t('tisch.hint.place', { r, c });
    this.o.onHint?.();
    this.dirty = true;
  }

  // ---------- Tastatur (spiel.md, 6.4) ----------

  /** Lose Gruppen in Lesereihenfolge: Zeilen von oben nach unten, darin von links nach rechts. */
  kbGroups() {
    const T = this.table, d = this.d();
    return T.order.filter((g) => !T.locked[g]).map((g) => ({ g, c: this.groupCenter(g) }))
      .sort((a, b) => Math.round(a.c[1] / d) - Math.round(b.c[1] / d) || a.c[0] - b.c[0]).map((x) => x.g);
  }

  groupCenter(g) {
    const T = this.table, m = T.members.get(g);
    let x = 0, y = 0;
    for (const p of m) { const [a, b] = T.toTable(g, T.cx[p], T.cy[p]); x += a; y += b; }
    return [x / m.length, y / m.length];
  }

  /** Wählt Gruppe g (-1: keine) und sagt sie an. */
  select(g, announce = true) {
    this.dr.sel = g;
    this.dirty = true;
    if (g < 0 || !announce) return;
    const list = this.kbGroups(), n = this.table.members.get(g).length;
    this.live.textContent = t(n === 1 ? 'tisch.kb.sel1' : 'tisch.kb.sel', { i: list.indexOf(g) + 1, k: list.length, n });
    this.showGroup(g);
  }

  /** Schwenkt, wenn die Gruppe nicht ganz sichtbar ist. */
  showGroup(g) {
    const dr = this.dr, a = dr.area, top = dr.topInset || 0, v = dr.view;
    const [x, y] = this.groupCenter(g), m = this.d();
    const [vx0, vy0] = dr.toTable(0, top), [vx1, vy1] = dr.toTable(a.w, a.h);
    if (x - m > vx0 && y - m > vy0 && x + m < vx1 && y + m < vy1) return;
    const to = { zoom: v.zoom, x: x - a.w / 2 / v.zoom, y: y - (top + (a.h - top) / 2) / v.zoom };
    if (reduceMotion()) Object.assign(v, to);
    else this.anim = { from: { ...v }, to, t0: performance.now(), dur: 250 };
    this.clampView?.();
  }

  /** Hebt die gewählte Gruppe an (für Pfeiltasten). */
  kbLift() {
    const g = this.dr.sel;
    if (g < 0 || this.dr.lift?.g === g) return;
    const [cx, cy] = this.groupCenter(g);
    this.table.toTop(g);
    this.dr.hint = null;
    this.dr.lift = { g, cx, cy };
    play('lift');
  }

  /** Legt eine angehobene Gruppe ab. Gibt die Gruppe danach zurück (nach Einrasten evtl. eine andere). */
  kbDrop() {
    const L = this.dr.lift;
    if (!L || this.mode === 'drag') return this.dr.sel;
    this.dr.lift = null;
    this.afterDrop(L.g);
    const g = this.lastDrop?.group ?? L.g;
    return this.table.locked[g] || !this.table.members.has(g) ? -1 : g;
  }

  key(e) {
    if (this.paused || this.finished || this.mode === 'drag' || e.ctrlKey || e.metaKey || e.altKey) return;
    const T = this.table, dr = this.dr, k = e.key;
    let g = dr.sel >= 0 && T.members.has(dr.sel) && !T.locked[dr.sel] ? dr.sel : -1;
    if (k === 'Tab') {
      const cur = this.kbDrop();
      const list = this.kbGroups();
      const i = list.indexOf(cur >= 0 ? cur : g);
      const j = i < 0 ? (e.shiftKey ? list.length - 1 : 0) : i + (e.shiftKey ? -1 : 1);
      // Am Ende der Liste: Tab verlässt den Tisch wie gewohnt (keine Falle)
      if (j < 0 || j >= list.length) { this.select(-1); return; }
      e.preventDefault();
      this.select(list[j]);
    } else if (k.startsWith('Arrow')) {
      e.preventDefault();
      const s = (e.shiftKey ? 4 : 24) / dr.view.zoom;
      const dx = k === 'ArrowLeft' ? -s : k === 'ArrowRight' ? s : 0, dy = k === 'ArrowUp' ? -s : k === 'ArrowDown' ? s : 0;
      if (g < 0) { dr.view.x += dx; dr.view.y += dy; this.clampView(); this.dirty = true; return; }
      this.kbLift();
      T.move(g, dx, dy);
      dr.lift.cx += dx; dr.lift.cy += dy;
      this.showGroup(g);
      this.dirty = true;
    } else if (k === 'Enter' && g >= 0) {
      e.preventDefault();
      const was = dr.lift?.g === g;
      const after = was ? this.kbDrop() : g;
      if (!was) this.live.textContent = t('tisch.kb.move');
      this.select(after, false);
    } else if ((k === 'r' || k === 'R') && g >= 0 && T.drehen) {
      e.preventDefault();
      const [cx, cy] = this.groupCenter(g);
      if (!T.rotate(g, cx, cy)) return;
      if (!reduceMotion()) dr.spin.set(g, { px: cx, py: cy, t0: performance.now() });
      play('turn');
      if (dr.lift?.g !== g) { T.toTop(g); this.afterDrop(g); this.select(this.kbAfter(g), false); }
      this.dirty = true;
    } else if (k === ' ') {
      e.preventDefault();
      this.kbDrop();
      const p = dr.trayItems()[0] ?? T.tray[0];
      if (p === undefined) { this.live.textContent = t('tisch.kb.empty'); return; }
      const a = dr.area, top = dr.topInset || 0;
      const [x, y] = dr.toTable(a.w / 2, (top + a.h) / 2);
      T.takeFromTray(p, x, y);
      this.select(T.group[p], false);
      this.kbLift();
      this.live.textContent = t('tisch.kb.taken', { k: T.tray.length });
      this.dirty = true;
      this.o.onSave();
    } else if (k === 'Escape' && g >= 0) {
      e.preventDefault();
      this.kbDrop();
      this.select(-1, false);
    }
  }

  kbAfter(g) {
    const r = this.lastDrop?.group ?? g;
    return this.table.locked[r] || !this.table.members.has(r) ? -1 : r;
  }

  // ---------- Sperre und Bereich (spiel.md, 6.5b) ----------

  setLock(on) {
    this.lockOn = on;
    settings.set({ lock: on });
    this.updateBar();
    this.live.textContent = t(on ? 'tisch.lock.on' : 'tisch.lock.off');
  }

  /** Wählt Bereich k des Rasters (null: ganzes Bild). Passt die Ansicht ein und filtert Ablage und Tisch. */
  setFokus(k, fit = true, save = true) {
    const dr = this.dr, net = this.o.net, g = gridSize(this.table.n);
    if (k == null) dr.fokus = null;
    else dr.fokus = { g, k, mask: regionMask(net, k, g), rect: regionRect(net, k, g) };
    dr.trayScroll = 0;
    if (fit) {
      const R = dr.fokus ? dr.fokus.rect : net.frame;
      const to = this.fitTarget(R, dr.fokus ? 0.3 : 0.06);
      if (reduceMotion()) Object.assign(dr.view, to);
      else this.anim = { from: { ...dr.view }, to, t0: performance.now(), dur: 350 };
    }
    this.updateBar();
    if (k != null) this.live.textContent = t('tisch.fokus.on', { k: k + 1, n: g * g, m: dr.fokus.mask.reduce((a, b) => a + b, 0) });
    else this.live.textContent = t('tisch.fokus.off');
    this.dirty = true;
    if (save) this.o.onSave();
  }

  /** Ziel-Ansicht, die Rechteck r mit Rand zeigt, ohne die aktuelle Ansicht zu verändern. */
  fitTarget(r, margin) {
    const dr = this.dr, v0 = { ...dr.view };
    dr.fit(r, margin);
    this.clampView();
    const to = { ...dr.view };
    Object.assign(dr.view, v0);
    return to;
  }

  updateBar() {
    const b = this.root.querySelector('[data-act=lock]');
    b.setAttribute('aria-pressed', String(this.lockOn));
    b.classList.toggle('zu', this.lockOn);
    const f = this.root.querySelector('[data-act=fokus-aus]'), F = this.dr.fokus;
    f.hidden = !F;
    if (F) { f.innerHTML = `<span class="wort">${t('tisch.fokus.word')} </span>${F.k + 1}/${F.g * F.g} ✕`; f.setAttribute('aria-label', t('tisch.fokus.leave')); }
  }

  setFilter(f) {
    this.dr.trayFilter = f;
    this.dr.trayScroll = 0;
    for (const x of this.root.querySelectorAll('[data-filter]')) x.setAttribute('aria-pressed', String(x.dataset.filter === f));
    this.dirty = true;
  }

  // ---------- Schleife ----------

  loop(now) {
    // Zeit läuft nur bei sichtbarem Tisch (spiel.md, 6.6)
    const dt = now - this.lastTick;
    this.lastTick = now;
    // dt kann negativ sein: Der Zeitstempel von requestAnimationFrame liegt vor lastTick, wenn lastTick
    // gerade gesetzt wurde (Start, Rückkehr aus dem Hintergrund, Menü zu). Dann zählt dieses Bild nicht.
    if (!document.hidden && !this.paused && !this.finished && dt > 0 && dt < 1000) {
      const before = Math.floor(this.ms / 1000);
      this.ms += dt;
      if (Math.floor(this.ms / 1000) !== before) this.updateHud();
    }
    if (this.mode === 'drag' && this.edge && now - this.edgeSince > 300) {
      // Ziehen an den Rand verschiebt den Tisch
      const z = this.dr.view.zoom, v = 8 / z;
      this.dr.view.x += this.edge[0] * v; this.dr.view.y += this.edge[1] * v;
      this.table.move(this.dragG, this.edge[0] * v, this.edge[1] * v);
      this.dr.lift.cx += this.edge[0] * v; this.dr.lift.cy += this.edge[1] * v;
      this.dr.dropLayer();
      this.dirty = true;
    }
    if (this.anim) {
      const a = this.anim, k = Math.min(1, (now - a.t0) / a.dur), e = 1 - (1 - k) ** 3;
      for (const key of ['x', 'y', 'zoom']) this.dr.view[key] = a.from[key] + (a.to[key] - a.from[key]) * e;
      if (k >= 1) this.anim = null;
      this.dirty = true;
    }
    if (this.dr.spin.size) this.dirty = true;
    if (this.dr.hint) {
      if (now > this.dr.hint.until) { this.dr.hint = null; this.dirty = true; }
      else if (!this.dr.hint.still) this.dirty = true;
    }
    // Laufende Effekte: jedes Bild neu zeichnen, auch das letzte. Zwischengespeicherte Ebenen zeigen sonst einen alten Stand.
    const busy = !!(this.dr.glide || this.dr.seam || this.dr.feier);
    if (busy) { this.dr.effects(); this.dr.dropLayer(); this.dr.pan = null; this.dirty = true; }
    if (this.dirty) {
      this.dirty = false;
      const d0 = performance.now();
      if (this.mode === 'drag' && this.dr.lift) this.dr.drawDrag();
      else if (this.mode === 'pan' && !this.anim) this.dr.drawPan();
      else this.dr.draw();
      this.drawTime(performance.now() - d0);
    }
    this.raf = requestAnimationFrame(this.loop);
  }

  updateHud() {
    this.hud.classList.toggle('aus', this.hudHidden);
    const time = formatTime(this.ms), k = this.table.placed(), n = this.table.n;
    this.hud.textContent = this.hudHidden ? '·' : `${time}${this.schmal ? '\n' : ' · '}${k} / ${n}`;
    // Screenreader hören die Werte, nicht nur den Namen der Anzeige (spiel.md, 6.6)
    const label = this.hudHidden ? t('tisch.hud.off') : t('tisch.hud.label', { time, k, n });
    this.hud.setAttribute('aria-label', label);
    this.hud.title = label;
    // Die Leiste weicht der Anzeige aus. Ändert sich deren Breite (mehr Ziffern), bricht die Leiste neu um.
    const w = this.hud.offsetWidth;
    if (w && w !== this.hudW) {
      this.hudW = w;
      this.root.style.setProperty('--hud-w', `${w}px`);
      const bar = this.root.querySelector('.leiste').getBoundingClientRect();
      this.dr.topInset = bar.bottom - this.canvas.getBoundingClientRect().top + 4;
    }
  }

  viewState() {
    const F = this.dr.fokus;
    return { ...this.dr.view, fokus: F ? { g: F.g, k: F.k } : null };
  }
}
