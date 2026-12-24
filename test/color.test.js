import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cut } from '../src/cut/index.js';
import { Table } from '../src/table/table.js';
import { sortByColor, pieceColors } from '../src/table/color.js';

const net = cut({ w: 1200, h: 900, n: 24, seed: 12 });

test('Nach Farbe: Grau zuerst, gleiche Farben beisammen, dunkel vor hell', () => {
  //            rot hell       grün        grau           rot dunkel  grün hell      schwarz
  const rgb = [220, 60, 60, 20, 120, 20, 128, 128, 128, 90, 10, 10, 90, 220, 90, 5, 5, 5];
  assert.deepEqual(sortByColor([0, 1, 2, 3, 4, 5], rgb), [5, 2, 3, 0, 1, 4]);
});

test('Mittlere Farbe je Teil: linke Bildhälfte rot, rechte blau', () => {
  const w = net.c * 8, h = net.r * 8, data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { const left = i % w < w / 2; data[4 * i] = left ? 255 : 0; data[4 * i + 2] = left ? 0 : 255; }
  const rgb = pieceColors(net, data, w, h);
  assert.ok(rgb[0] > 240 && rgb[2] < 15);
  const q = net.c - 1;
  assert.ok(rgb[3 * q] < 15 && rgb[3 * q + 2] > 240);
});

test('Schalen: ablegen, speichern, laden; Herausnehmen und alte Stände ohne Schale', () => {
  const t = new Table(net), p = t.tray[3];
  t.takeFromTray(p, 5000, 5000);
  t.putInTray(p, 0, 2);
  const s = structuredClone(t.serialize());
  const u = new Table(net, {}, s);
  assert.equal(u.bowl[p], 2);
  u.takeFromTray(p, 0, 0);
  assert.equal(u.bowl[p], 0);
  delete s.schale;
  assert.equal(new Table(net, {}, s).bowl[p], 0);
});
