import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridFor, maxPiecesFor, PIECE_COUNTS } from '../src/cut/layout.js';

// Erwartete Raster aus spiel.md, 3.3 (geprüfte Beispiele).
const TABLE = {
  '2048x1536': ['4x3', '6x4', '8x6', '11x9', '17x12', '20x15', '26x19', '37x27'],
  '1536x2048': ['3x4', '4x6', '6x8', '9x11', '12x17', '15x20', '19x26', '27x37'],
  '2048x1152': ['5x3', '6x4', '10x5', '14x7', '18x11', '23x13', '30x17', '42x24'],
  '2048x2048': ['3x3', '5x5', '7x7', '10x10', '14x14', '17x17', '22x23', '31x32'],
  '2048x945': ['5x2', '8x3', '10x5', '14x7', '20x10', '25x12', '33x15', '47x21'],
};

test('Raster entspricht der Tabelle in spiel.md 3.3', () => {
  for (const [size, rows] of Object.entries(TABLE)) {
    const [w, h] = size.split('x').map(Number);
    PIECE_COUNTS.forEach((n, i) => {
      const g = gridFor(w, h, n);
      assert.equal(`${g.c}x${g.r}`, rows[i], `${size} N=${n}`);
    });
  }
});

test('Teile sind fast quadratisch und mindestens 40 px groß', () => {
  for (const [w, h] of [[2048, 1536], [800, 600], [2048, 945], [945, 2048], [300, 300]])
    for (let n = 4; n <= 1000; n += 37) {
      const g = gridFor(w, h, n);
      assert.ok(g.cw >= 40 && g.ch >= 40, `${w}x${h} N=${n}`);
      const q = g.cw / g.ch;
      assert.ok(q >= 0.8 && q <= 1.25, `${w}x${h} N=${n} q=${q}`);
    }
});

test('Untergrenze: 600 × 400 px erlaubt höchstens 150 Teile', () => {
  assert.equal(maxPiecesFor(600, 400), 150);
  assert.ok(gridFor(600, 400, 1000).n <= 150);
});
