import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitAspect, resizeFromCorner, ASPECTS } from '../src/ui/crop.js';

test('Seitenverhältnis: größtes Rechteck, Mitte bleibt, im Bild', () => {
  for (const [W, H] of [[2048, 1365], [1365, 2048], [2048, 2048]])
    for (const a of Object.values(ASPECTS)) {
      const r = fitAspect(W, H, a, W * 0.3, H * 0.6);
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H);
      if (a) {
        assert.ok(Math.abs(r.w / r.h - a) < 0.01, `${W}x${H} a=${a}`);
        assert.ok(r.w === W || r.h === H, 'so groß wie möglich');
      }
    }
});

test('Ecke ziehen: feste Ecke bleibt, Mindestgröße 300 px, im Bild', () => {
  const W = 2000, H = 1500;
  let r = resizeFromCorner(W, H, [100, 100], [1200, 900], null);
  assert.deepEqual(r, { x: 100, y: 100, w: 1100, h: 800 });
  r = resizeFromCorner(W, H, [100, 100], [150, 120], null);
  assert.equal(r.w, 300); assert.equal(r.h, 300);
  r = resizeFromCorner(W, H, [1000, 1000], [5000, 5000], null);
  assert.equal(r.x + r.w, W); assert.equal(r.y + r.h, H);
  r = resizeFromCorner(W, H, [1000, 800], [200, 100], null); // nach links oben
  assert.deepEqual(r, { x: 200, y: 100, w: 800, h: 700 });
  r = resizeFromCorner(W, H, [100, 100], [900, 300], 1);
  assert.equal(r.w, r.h);
  assert.ok(r.w >= 300);
  r = resizeFromCorner(W, H, [100, 100], [3000, 3000], 16 / 9);
  assert.ok(r.x + r.w <= W && r.y + r.h <= H);
  assert.ok(Math.abs(r.w / r.h - 16 / 9) < 0.01);
});
