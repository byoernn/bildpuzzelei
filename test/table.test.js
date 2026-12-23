import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cut } from '../src/cut/index.js';
import { Table } from '../src/table/table.js';
import { stream } from '../src/cut/rng.js';

const net100 = cut({ w: 1200, h: 900, n: 100, seed: 11 });
const net24 = cut({ w: 1200, h: 900, n: 24, seed: 12 });

/** Tisch mit allen Teilen verstreut um den Rahmen (Startlage bis Version 0.9.7). */
function scattered(net) {
  const t = new Table(net), perm = t.tray.splice(0);
  for (const p of perm) t.inTray[p] = 0;
  t.scatter(perm, stream(net.seed, 'lage'));
  return t;
}

test('Neuer Tisch: alle Teile in der Ablage, gleiche Reihenfolge bei gleichem Startwert', () => {
  for (const net of [net100, net24]) {
    const a = new Table(net);
    assert.deepEqual([...a.tray].sort((x, y) => x - y), Array.from({ length: net.n }, (_, i) => i));
    assert.equal(a.order.length, 0);
    assert.deepEqual(new Table(net).tray, a.tray);
  }
});

test('Alter Stand mit verstreuten Teilen lädt unverändert', () => {
  const a = scattered(net24);
  const b = new Table(net24, {}, structuredClone(a.serialize()));
  assert.equal(b.tray.length, 0);
  assert.equal(b.order.length, net24.n);
  for (let i = 0; i < net24.n; i++) assert.ok(Math.abs(b.gx[i] - a.gx[i]) < 0.01 && Math.abs(b.gy[i] - a.gy[i]) < 0.01);
});

test('Einrasten nur bei Nachbarn, gleicher Drehung und Abstand unter τ', () => {
  const t = new Table(net100);
  const c = net100.c;
  t.takeFromTray(0, 5000, 5000);
  t.takeFromTray(1, 0, 0);
  t.takeFromTray(c + 5, 0, 0); // kein Nachbar von 0
  const tau = t.tolerance(1);
  // Teil 1 relativ richtig zu Teil 0, knapp innerhalb τ
  t.gx[1] = t.gx[0] + tau * 0.9; t.gy[1] = t.gy[0];
  t.gx[c + 5] = t.gx[0]; t.gy[c + 5] = t.gy[0];
  let r = t.drop(1, 1);
  assert.equal(r.snapped, 1);
  assert.equal(t.group[0], t.group[1]);
  assert.notEqual(t.group[c + 5], t.group[0]);
  // knapp außerhalb τ rastet nicht
  t.takeFromTray(2, 0, 0);
  t.gx[2] = t.gx[t.group[1]] + tau * 1.1; t.gy[2] = t.gy[t.group[1]];
  r = t.drop(2, 1);
  assert.equal(r.snapped, 0);
});

test('τ liegt zwischen 0,15 und 0,3 Teilgrößen', () => {
  const t = new Table(net100);
  assert.equal(t.tolerance(100), 0.15 * t.d);
  assert.equal(t.tolerance(0.001), 0.3 * t.d);
  assert.equal(t.tolerance(12 / (0.2 * t.d)), 0.2 * t.d);
});

test('Andere Drehung verhindert Einrasten, Drehen um einen Punkt hält ihn fest', () => {
  const t = new Table(net100, { drehen: true });
  for (const p of [0, 1]) { t.takeFromTray(p, 0, 0); t.rot[p] = 0; t.gx[p] = 100; t.gy[p] = 100; }
  t.rot[1] = 1;
  assert.equal(t.drop(1, 1).snapped, 0);
  const [x0, y0] = t.toTable(1, t.cx[1], t.cy[1]);
  t.rotate(1, x0, y0);
  const [x1, y1] = t.toTable(1, t.cx[1], t.cy[1]);
  assert.ok(Math.abs(x1 - x0) < 1e-9 && Math.abs(y1 - y0) < 1e-9);
  assert.equal(t.rot[1], 2);
  t.rotate(1, x0, y0); t.rotate(1, x0, y0);
  assert.equal(t.rot[1], 0);
  t.gx[1] = 100; t.gy[1] = 100;
  assert.equal(t.drop(1, 1).snapped, 1);
});

test('Kette: ein Ablegen verbindet mehrere Gruppen', () => {
  const t = new Table(net100);
  for (const p of [0, 1, 2]) { t.takeFromTray(p, 0, 0); t.gx[p] = 300; t.gy[p] = 300; }
  t.gx[1] = 305;
  const r = t.drop(1, 1);
  assert.equal(r.snapped, 2);
  assert.equal(t.members.get(r.group).length, 3);
});

test('Rahmen: Gruppe bei t ≈ 0 wird fest und zählt als am Platz', () => {
  const t = new Table(net100);
  t.takeFromTray(7, 0, 0);
  t.gx[7] = 3; t.gy[7] = -2;
  const r = t.drop(7, 1);
  assert.ok(r.framed);
  assert.equal(t.locked[7], 1);
  assert.equal(t.gx[7], 0);
  assert.equal(t.placed(), 1);
  t.move(7, 50, 50);
  assert.equal(t.gx[7], 0, 'feste Gruppe bewegt sich nicht');
  assert.equal(t.putInTray(7), false);
});

test('Fertig: alle Teile in einer Gruppe; Testhilfe löst bis auf 1 Teil', () => {
  const t = new Table(net100);
  t.solveAllBut(1);
  assert.equal(t.placed(), net100.n - 1);
  assert.equal(t.isDone(), false);
  const last = t.tray[0];
  t.takeFromTray(last, 0, 0);
  t.gx[last] = 2; t.gy[last] = 1;
  const r = t.drop(last, 1);
  assert.ok(r.done);
  assert.equal(t.placed(), net100.n);
});

test('Speichern und Laden ergibt denselben Tisch', () => {
  const t = new Table(net100, { drehen: true });
  for (let p = 0; p < 30; p++) t.takeFromTray(t.tray[0], p * 40, p * 17);
  t.gx[t.group[0]] = 0; t.gy[t.group[0]] = 0; t.rot[t.group[0]] = 0; t.drop(t.group[0], 1);
  const s = t.serialize();
  const u = new Table(net100, { drehen: true }, structuredClone(s));
  assert.deepEqual(u.tray, t.tray);
  assert.deepEqual(u.order, t.order);
  assert.deepEqual(Array.from(u.group), Array.from(t.group));
  assert.equal(u.placed(), t.placed());
  for (const g of t.members.keys()) {
    assert.ok(Math.abs(u.gx[g] - t.gx[g]) < 1e-2);
    assert.equal(u.rot[g], t.rot[g]);
  }
  assert.ok(s.group.byteLength + s.gx.byteLength * 2 + s.rot.byteLength * 2 + s.tray.byteLength + s.order.byteLength < 20000);
});

test('Aufräumen legt nur lose Einzelteile zurück', () => {
  const t = scattered(net24);
  t.gx[t.group[1]] = t.gx[t.group[0]]; t.gy[t.group[1]] = t.gy[t.group[0]];
  t.drop(t.group[1], 1);
  const moved = t.tidy();
  assert.equal(moved, 22);
  assert.equal(t.tray.length, 22);
  assert.equal(t.order.length, 1);
});
