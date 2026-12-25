import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LENS_R, LENS_BELOW, lensScale, lensPlace, lensClampX } from '../src/render/lens.js';

test('Linse: nur für kleine Teile, höchstens vierfach', () => {
  assert.equal(lensScale(LENS_BELOW), 0);
  assert.equal(lensScale(120), 0);
  assert.ok(lensScale(38) > 1.4);
  assert.equal(lensScale(5), 4);
});

test('Linse: verdeckt das Teil nirgends, bleibt im Bild und gleitet', () => {
  for (const [w, h, top] of [[390, 752, 110], [360, 548, 110], [752, 390, 60]]) {
    for (const size of [12, 30, 43]) {
      for (let px = 0; px <= w; px += 13) {
        let side = 0, last = null;
        for (let py = h; py >= 0; py -= 2) {
          const l = lensPlace(px, py, size, side, { w, top });
          if (last && last.dx >= 1) assert.equal(l.side, side, 'Seite bleibt beim Hochziehen');
          if (last) assert.ok(Math.abs(l.y - last.y) <= 2 + 1e-9, 'kein Sprung in der Höhe');
          side = l.side; last = l;
          const x = lensClampX(px + l.side * l.dx, w);
          assert.ok(x - LENS_R >= 0 && x + LENS_R <= w && l.y - LENS_R >= top - 1e-9, `${w}: im Bild`);
          assert.ok(Math.hypot(x - px, l.y - py) >= LENS_R + size / 2, `${w} ${px},${py}: verdeckt das Teil`);
        }
      }
    }
  }
});
