// Tisch-Logik (spiel.md, Kapitel 5 und 7.2). Rein, ohne DOM: läuft auf der Seite und in Node.
//
// Koordinaten: Puzzlekoordinaten = Bildpunkte des Ausschnitts. Ein Punkt p eines Teils liegt auf dem
// Tisch bei R(rot)·p + t. rot zählt Schritte von rotStep Grad im Uhrzeigersinn (y zeigt nach unten).
// Der Rahmen ist die Lage t = (0, 0), rot = 0. Gruppen dort sind fest (locked).
import { stream } from '../cut/rng.js';

/** Anzahl der Drehschritte für einen vollen Kreis. */
const stepsFor = (rotStep) => Math.round(360 / rotStep);

/** cos und sin für Schritt k bei 90° oder 60° ohne Winkelfunktionen. */
function cs(k, rotStep) {
  if (rotStep === 90) return [[1, 0], [0, 1], [-1, 0], [0, -1]][k & 3];
  const h = Math.sqrt(3) / 2;
  return [[1, 0], [0.5, h], [-0.5, h], [-1, 0], [-0.5, -h], [0.5, -h]][k % 6];
}

export class Table {
  /**
   * @param net Kantennetz aus cut()
   * @param opts { drehen, frame = true }
   * @param state gespeicherter Stand (spiel.md, 7.2) oder undefined für einen neuen Tisch
   */
  constructor(net, opts = {}, state) {
    this.net = net;
    this.n = net.n;
    this.rotStep = net.rotStep;
    this.steps = stepsFor(net.rotStep);
    this.drehen = !!opts.drehen;
    this.frame = opts.frame !== false;
    const n = this.n;

    // Teilgröße d und Mittelpunkt jedes Teils
    this.d = Math.min(net.frame.w / net.c, net.frame.h / net.r);
    this.cx = new Float64Array(n);
    this.cy = new Float64Array(n);
    for (let i = 0; i < n; i++) { this.cx[i] = net.pieces[i].cx; this.cy[i] = net.pieces[i].cy; }

    // Nachbarn aus dem Kantennetz
    this.nb = Array.from({ length: n }, () => []);
    for (const e of net.edges) if (e.l >= 0 && e.r >= 0) { this.nb[e.l].push(e.r); this.nb[e.r].push(e.l); }

    // Gruppen: Id = Index eines Teils. Nur Wurzeln (group[g] === g) sind gültige Gruppen.
    this.group = new Int32Array(n);
    this.gx = new Float64Array(n);
    this.gy = new Float64Array(n);
    this.rot = new Uint8Array(n);
    this.locked = new Uint8Array(n);
    this.inTray = new Uint8Array(n);
    this.bowl = new Uint8Array(n); // Schale je Teil in der Ablage: 0 keine, sonst 1 bis 3 (spiel.md, 6.2)
    this.members = new Map();
    this.order = []; // Zeichenreihenfolge der Gruppen auf dem Tisch, unten zuerst
    this.tray = [];  // Teile in der Ablage

    if (state) this.load(state);
    else this.reset(opts.seed ?? net.seed);
  }

  /** Neuer Tisch: Startdrehung und Lage aus den Strömen drehung und lage (spiel.md, 5.4 und 6.2). */
  reset(seed) {
    const n = this.n;
    this.members.clear();
    this.order = [];
    this.tray = [];
    const rd = stream(seed, 'drehung');
    for (let i = 0; i < n; i++) {
      this.group[i] = i;
      this.members.set(i, [i]);
      this.rot[i] = this.drehen ? rd.int(this.steps) : 0;
      this.locked[i] = 0; this.bowl[i] = 0;
      this.gx[i] = 0; this.gy[i] = 0;
    }
    const lage = stream(seed, 'lage');
    const perm = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = lage.int(i + 1); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    this.tray = perm;
    for (const i of perm) this.inTray[i] = 1;
  }

  /**
   * Verteilt die Teile auf Plätze rund um den Rahmen: ein Gitter mit Abstand 1,75 d (Platz für Nasen),
   * ohne Zellen über dem Rahmen. Die nächsten Plätze zum Rahmen werden zufällig belegt.
   * Nur für die Messseite: Ein neuer Tisch beginnt mit allen Teilen in der Ablage (spiel.md, 6.2).
   */
  scatter(perm, rng) {
    const F = this.net.frame, d = this.d, cell = d * 1.75;
    const spots = [];
    for (let ring = 1; spots.length < perm.length * 1.3; ring++) {
      spots.length = 0;
      const nx = Math.ceil(F.w / cell), ny = Math.ceil(F.h / cell);
      const ox = F.x + F.w / 2 - (nx / 2) * cell, oy = F.y + F.h / 2 - (ny / 2) * cell; // Gitter mittig zum Rahmen
      for (let i = -ring; i < nx + ring; i++)
        for (let j = -ring; j < ny + ring; j++) {
          const x = ox + (i + 0.5) * cell, y = oy + (j + 0.5) * cell;
          // Abstand der Zelle zum Rahmen in Zellen (0 = überlappt)
          const dx = Math.max(F.x - (x + cell / 2), x - cell / 2 - (F.x + F.w), 0);
          const dy = Math.max(F.y - (y + cell / 2), y - cell / 2 - (F.y + F.h), 0);
          if (dx <= 1e-9 && dy <= 1e-9) continue;
          spots.push([x, y, Math.max(dx, dy)]);
        }
    }
    spots.sort((a, b) => a[2] - b[2]);
    const use = spots.slice(0, Math.ceil(perm.length * 1.3));
    for (let i = use.length - 1; i > 0; i--) { const j = rng.int(i + 1); [use[i], use[j]] = [use[j], use[i]]; }
    perm.forEach((p, k) => {
      const [x, y] = use[k];
      this.placePieceCenter(p, x + rng.range(-0.06, 0.06) * d, y + rng.range(-0.06, 0.06) * d);
      this.order.push(p);
    });
  }

  // ---------- Geometrie ----------

  /** Tischpunkt eines Puzzlepunkts in Gruppe g. */
  toTable(g, px, py) {
    const [c, s] = cs(this.rot[g], this.rotStep);
    return [c * px - s * py + this.gx[g], s * px + c * py + this.gy[g]];
  }

  /** Puzzlepunkt zu einem Tischpunkt in Gruppe g. */
  toPuzzle(g, x, y) {
    const [c, s] = cs(this.rot[g], this.rotStep);
    const dx = x - this.gx[g], dy = y - this.gy[g];
    return [c * dx + s * dy, -s * dx + c * dy];
  }

  angle(g) { return this.rot[g] * this.rotStep; }

  /** Setzt die Gruppe von Teil p so, dass der Mittelpunkt von p bei (x, y) liegt. */
  placePieceCenter(p, x, y) {
    const g = this.group[p];
    const [c, s] = cs(this.rot[g], this.rotStep);
    this.gx[g] = x - (c * this.cx[p] - s * this.cy[p]);
    this.gy[g] = y - (s * this.cx[p] + c * this.cy[p]);
  }

  /** Verschiebt Gruppe g um (dx, dy). Feste Gruppen bewegen sich nicht. */
  move(g, dx, dy) {
    if (this.locked[g]) return;
    this.gx[g] += dx; this.gy[g] += dy;
  }

  /** Dreht Gruppe g um einen Schritt um den Tischpunkt (px, py) (spiel.md, 5.4). */
  rotate(g, px, py) {
    if (this.locked[g] || !this.drehen) return false;
    const [c, s] = cs(1, this.rotStep);
    const dx = this.gx[g] - px, dy = this.gy[g] - py;
    this.gx[g] = px + c * dx - s * dy;
    this.gy[g] = py + s * dx + c * dy;
    this.rot[g] = (this.rot[g] + 1) % this.steps;
    return true;
  }

  /** Holt Gruppe g nach oben. */
  toTop(g) {
    const i = this.order.indexOf(g);
    if (i >= 0) this.order.splice(i, 1);
    this.order.push(g);
  }

  // ---------- Ablage ----------

  /** Nimmt Teil p aus der Ablage und legt seinen Mittelpunkt auf (x, y). */
  takeFromTray(p, x, y) {
    const i = this.tray.indexOf(p);
    if (i < 0) return false;
    this.tray.splice(i, 1);
    this.inTray[p] = 0;
    this.bowl[p] = 0;
    this.placePieceCenter(p, x, y);
    this.order.push(this.group[p]);
    return true;
  }

  /** Legt eine lose Gruppe aus einem Teil zurück in die Ablage, an Position at (Standard: vorne), wahlweise in eine Schale. */
  putInTray(g, at = 0, bowl = 0) {
    if (this.locked[g] || this.members.get(g).length !== 1) return false;
    const i = this.order.indexOf(g);
    if (i >= 0) this.order.splice(i, 1);
    this.inTray[g] = 1;
    this.bowl[g] = bowl;
    this.tray.splice(Math.max(0, Math.min(at, this.tray.length)), 0, g);
    return true;
  }

  /** „Aufräumen“: alle losen Einzelteile vom Tisch in die Ablage (spiel.md, 6.2). */
  tidy() {
    const loose = this.order.filter((g) => !this.locked[g] && this.members.get(g).length === 1);
    for (const g of loose) this.putInTray(g, this.tray.length);
    return loose.length;
  }

  // ---------- Einrasten ----------

  tolerance(zoom) {
    const d = this.d;
    return Math.min(0.3 * d, Math.max(0.15 * d, 12 / (zoom || 1)));
  }

  /** Nachbargruppen von Gruppe g (ohne Ablage). */
  neighbourGroups(g) {
    const out = new Set();
    for (const p of this.members.get(g))
      for (const q of this.nb[p]) {
        const h = this.group[q];
        if (h !== g && !this.inTray[q]) out.add(h);
      }
    return out;
  }

  /**
   * Prüft nach dem Ablegen von g das Einrasten bei Nachbarn und im Rahmen, auch als Kette (spiel.md, 5.2).
   * @returns { group, snapped: Anzahl der Verbindungen, framed: im Rahmen eingerastet, done }
   */
  drop(g, zoom = 1) {
    const tau = this.tolerance(zoom), tau2 = tau * tau;
    let snapped = 0, framed = false;
    let changed = true;
    while (changed) {
      changed = false;
      let best = -1, bestD = Infinity;
      for (const h of this.neighbourGroups(g)) {
        if (this.rot[h] !== this.rot[g]) continue;
        const dx = this.gx[h] - this.gx[g], dy = this.gy[h] - this.gy[g];
        const dd = dx * dx + dy * dy;
        if (dd < tau2 && dd < bestD) { best = h; bestD = dd; }
      }
      if (best >= 0) { g = this.merge(g, best); snapped++; changed = true; continue; }
      if (this.frame && !this.locked[g] && this.rot[g] === 0 && this.gx[g] * this.gx[g] + this.gy[g] * this.gy[g] < tau2) {
        this.gx[g] = 0; this.gy[g] = 0; this.locked[g] = 1; framed = true; changed = true;
      }
    }
    const done = this.isDone();
    return { group: g, snapped, framed, done };
  }

  /** Verschmilzt zwei Gruppen. Die feste oder größere Gruppe behält ihre Lage. */
  merge(a, b) {
    const ma = this.members.get(a), mb = this.members.get(b);
    let keep = a, gone = b;
    if (this.locked[b] && !this.locked[a]) { keep = b; gone = a; }
    else if (this.locked[a] === this.locked[b] && mb.length > ma.length) { keep = b; gone = a; }
    const mk = this.members.get(keep), mg = this.members.get(gone);
    for (const p of mg) { this.group[p] = keep; mk.push(p); }
    this.members.delete(gone);
    const oi = this.order.indexOf(gone);
    if (oi >= 0) this.order.splice(oi, 1);
    // Die verschmolzene Gruppe kommt nach oben, wenn eine der beiden oben lag.
    this.toTop(keep);
    return keep;
  }

  isDone() { return this.members.size === 1 && this.tray.length === 0; }

  /** Zahl der Teile, die im Rahmen fest liegen (spiel.md, 6.6). */
  placed() {
    let k = 0;
    for (const [g, m] of this.members) if (this.locked[g]) k += m.length;
    return k;
  }

  /** Legt die fertige Gruppe in den Rahmen (spiel.md, 5.5). */
  settle() {
    if (!this.isDone()) return false;
    const [g] = this.members.keys();
    this.gx[g] = 0; this.gy[g] = 0; this.rot[g] = 0; this.locked[g] = 1;
    return true;
  }

  /** Lösung bis auf k Teile, nur für Tests (spiel.md, 10). */
  solveAllBut(k = 1) {
    const keep = new Set();
    for (let i = this.n - 1; i >= 0 && keep.size < k; i--) keep.add(i);
    this.tray = this.tray.filter((p) => keep.has(p));
    for (let i = 0; i < this.n; i++) {
      if (keep.has(i)) continue;
      if (this.inTray[i]) { this.inTray[i] = 0; this.order.push(this.group[i]); }
      const g = this.group[i];
      this.gx[g] = 0; this.gy[g] = 0; this.rot[g] = 0;
    }
    for (let i = 0; i < this.n; i++) if (!keep.has(i)) this.drop(this.group[i], 1);
  }

  // ---------- Speichern (spiel.md, 7.2) ----------

  serialize() {
    const n = this.n;
    const group = new Uint16Array(n), rot = new Uint8Array(n), locked = new Uint8Array(n);
    const gx = new Float32Array(n), gy = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      group[i] = this.group[i];
      gx[i] = this.gx[i]; gy[i] = this.gy[i]; rot[i] = this.rot[i]; locked[i] = this.locked[i];
    }
    return { v: 1, group, gx, gy, rot, locked, schale: Uint8Array.from(this.bowl), tray: Uint16Array.from(this.tray), order: Uint16Array.from(this.order) };
  }

  load(s) {
    const n = this.n;
    if (s.group.length !== n) throw new Error('Stand passt nicht zum Netz');
    this.members.clear();
    for (let i = 0; i < n; i++) {
      this.group[i] = s.group[i];
      this.gx[i] = s.gx[i]; this.gy[i] = s.gy[i]; this.rot[i] = s.rot[i]; this.locked[i] = s.locked?.[i] ?? 0;
      this.inTray[i] = 0;
      this.bowl[i] = s.schale?.[i] ?? 0; // fehlt in Ständen bis Version 0.9.9
    }
    for (let i = 0; i < n; i++) {
      const g = this.group[i];
      let m = this.members.get(g);
      if (!m) this.members.set(g, (m = []));
      m.push(i);
    }
    this.tray = Array.from(s.tray);
    for (const p of this.tray) this.inTray[p] = 1;
    this.order = Array.from(s.order).filter((g) => this.members.has(g) && !this.inTray[g]);
    // Gruppen, die weder in order noch in der Ablage sind, kommen oben dazu (Schutz gegen alte Stände).
    for (const g of this.members.keys()) if (!this.inTray[g] && !this.order.includes(g)) this.order.push(g);
  }
}
