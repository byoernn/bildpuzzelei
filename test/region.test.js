import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cut } from '../src/cut/index.js';
import { gridSize, regionOf, regionRect, regionMask } from '../src/table/region.js';

test('Rastergröße je Teilezahl', () => {
  assert.equal(gridSize(24), 2); assert.equal(gridSize(100), 2);
  assert.equal(gridSize(300), 3); assert.equal(gridSize(500), 4); assert.equal(gridSize(1000), 4); assert.equal(gridSize(1500), 5);
});

for (const [w, h, n] of [[1600, 1200, 24], [1600, 1200, 300], [1200, 1600, 500], [2048, 1152, 1000]]) {
  test(`Bereiche teilen alle Teile auf (${w}×${h}, ${n})`, () => {
    const net = cut({ w, h, n, seed: 7 });
    const g = gridSize(net.pieces.length);
    let sum = 0, area = 0;
    for (let k = 0; k < g * g; k++) {
      const m = regionMask(net, k, g), R = regionRect(net, k, g);
      const cnt = m.reduce((a, b) => a + b, 0);
      assert.ok(cnt > 0, `Bereich ${k} leer`);
      sum += cnt; area += R.w * R.h;
      // Jeder Teil-Mittelpunkt liegt in seinem Bereich
      for (let p = 0; p < m.length; p++) if (m[p]) {
        const P = net.pieces[p];
        assert.ok(P.cx >= R.x - 1e-6 && P.cx <= R.x + R.w + 1e-6 && P.cy >= R.y - 1e-6 && P.cy <= R.y + R.h + 1e-6, `Teil ${p} außerhalb von ${k}`);
      }
    }
    assert.equal(sum, net.pieces.length);
    assert.ok(Math.abs(area - net.frame.w * net.frame.h) < 1e-3, 'Bereiche decken den Rahmen');
    assert.equal(regionOf(net, 0, g), 0);
    assert.equal(regionOf(net, net.pieces.length - 1, g), g * g - 1);
  });
}
