import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cut } from '../src/cut/index.js';
import { Table } from '../src/table/table.js';
import { hint, placeOf } from '../src/table/hint.js';

const net = cut({ w: 1200, h: 900, n: 100, seed: 21 });
const corner = (p) => net.pieces[p].edges.filter((s) => net.edges[Math.abs(s) - 1].border).length >= 2;
const place = (t, p) => { if (t.inTray[p]) t.takeFromTray(p, 0, 0); const g = t.group[p]; t.gx[g] = 0; t.gy[g] = 0; t.rot[g] = 0; t.drop(g, 1); };

test('Tipp: leerer Rahmen zeigt zuerst eine Ecke', () => {
  const t = new Table(net);
  const p = hint(t, net);
  assert.ok(corner(p), `Teil ${p} ist keine Ecke`);
});

test('Tipp: Teil, das an ein Teil im Rahmen grenzt; Filter wird beachtet', () => {
  const t = new Table(net);
  place(t, 0);
  assert.ok(t.locked[t.group[0]]);
  let p = hint(t, net);
  assert.ok(t.nb[p].includes(0), `Teil ${p} grenzt nicht an Teil 0`);
  // Filter Innen: Nachbarn von Teil 0 sind Randteile oder ein Innenteil; Ergebnis muss Innen sein
  p = hint(t, net, { filter: 'innen' });
  assert.equal(net.pieces[p].border, false);
});

test('Tipp: zuletzt angefasstes Teil hat Vorrang; feste Teile nie; nichts mehr lose ergibt -1', () => {
  const t = new Table(net);
  assert.equal(hint(t, net, { focus: 57 }), 57);
  place(t, 57);
  assert.notEqual(hint(t, net, { focus: 57 }), 57);
  t.solveAllBut(1);
  const last = hint(t, net);
  assert.ok(last >= 0 && !t.locked[t.group[last]]);
  place(t, last);
  assert.equal(hint(t, net), -1);
});

test('Tipp: Teile auf dem Tisch vor Teilen in der Ablage, nah an der Mitte', () => {
  const t = new Table(net);
  place(t, 0);
  const nbs = t.nb[0].filter((q) => !t.locked[t.group[q]]);
  t.takeFromTray(nbs[1], 3000, 3000);
  assert.equal(hint(t, net), nbs[1]);
  t.takeFromTray(nbs[0], 100, 100);
  assert.equal(hint(t, net, { center: [100, 100] }), nbs[0]);
  assert.equal(hint(t, net, { center: [3000, 3000] }), nbs[1]);
});

test('Platz als Reihe und Spalte', () => {
  assert.deepEqual(placeOf(net, 0), { r: 1, c: 1 });
  const last = net.pieces.reduce((b, P, i) => (P.cx + P.cy > net.pieces[b].cx + net.pieces[b].cy ? i : b), 0);
  assert.deepEqual(placeOf(net, last), { r: net.r, c: net.c });
});
