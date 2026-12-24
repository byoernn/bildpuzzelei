import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cut } from '../src/cut/index.js';
import { Table } from '../src/table/table.js';
import { snapshot, glideOf, newSeams, edgesPath } from '../src/table/seam.js';

const net = cut({ w: 1200, h: 900, n: 24, seed: 12 });
const c = net.c;

test('Neue Fuge: nur die Kante zwischen den zwei verbundenen Teilen', () => {
  const t = new Table(net);
  t.takeFromTray(0, 5000, 5000);
  t.takeFromTray(1, 5000 + t.cx[1] - t.cx[0] + 4, 5000 + t.cy[1] - t.cy[0] - 3);
  const before = snapshot(t), r = t.drop(1, 1);
  assert.equal(r.snapped, 1);
  const seams = newSeams(t, r.group, before);
  assert.equal(seams.length, 1);
  assert.deepEqual([seams[0].l, seams[0].r].sort(), [0, 1]);
  assert.match(edgesPath(seams), /^M.*C/);
  // Genau ein Teil gleitet, um den Versatz beim Ablegen (die feste Gruppe bleibt liegen)
  const g = glideOf(t, r.group, before);
  assert.equal(g.size, 1);
  const [[, [dx, dy]]] = g;
  assert.ok(Math.abs(Math.hypot(dx, dy) - 5) < 1e-6);
});

test('Im Rahmen: Randkanten leuchten, ein inneres Teil allein mit ganzem Umriss', () => {
  const t = new Table(net);
  t.takeFromTray(0, t.cx[0] + 2, t.cy[0]);
  let before = snapshot(t), r = t.drop(0, 1);
  assert.ok(r.framed);
  assert.ok(newSeams(t, r.group, before).every((e) => e.l < 0 || e.r < 0));
  const p = 2 * c + 2; // inneres Teil ohne Nachbarn auf dem Tisch
  t.takeFromTray(p, t.cx[p], t.cy[p]);
  before = snapshot(t); r = t.drop(p, 1);
  assert.ok(r.framed);
  assert.equal(newSeams(t, r.group, before).length, 4);
});

test('Gleiten einer gedrehten Gruppe: Weg stimmt in Puzzlekoordinaten', () => {
  const t = new Table(net, { drehen: true });
  t.rot[0] = 1; t.rot[1] = 1;
  t.takeFromTray(0, 5000, 5000);
  t.takeFromTray(1, 0, 0);
  t.gx[1] = t.gx[0] + 6; t.gy[1] = t.gy[0];
  const before = snapshot(t), r = t.drop(1, 1);
  const [[p, [dx, dy]]] = glideOf(t, r.group, before);
  const [x, y] = t.toTable(r.group, t.cx[p] + dx, t.cy[p] + dy);
  assert.ok(Math.abs(x - before.x[p]) < 1e-6 && Math.abs(y - before.y[p]) < 1e-6);
});
