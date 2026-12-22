import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cut, netHash, piecePolygon } from '../src/cut/index.js';
import { polygonArea, segmentsCross } from '../src/cut/geom.js';
import { stream } from '../src/cut/rng.js';

// 250 Startwerte je Zusatz-Kombination = 1000 je Muster (spiel.md, 10). BP_SEEDS verkleinert den Lauf.
const SEEDS = Number(process.env.BP_SEEDS) || 250;
const EXTRAS = [{}, { randVerborgen: true }, { gleichfoermig: true }, { randVerborgen: true, gleichfoermig: true }];

test('Netz: jede innere Kante gehört zu 2 Teilen, jede Randkante zu 1', () => {
  for (const extras of EXTRAS) {
    const net = cut({ w: 1600, h: 1200, n: 100, seed: 7, extras });
    const uses = new Array(net.edges.length).fill(0);
    net.pieces.forEach((p, i) => p.edges.forEach((s) => {
      const E = net.edges[Math.abs(s) - 1];
      uses[Math.abs(s) - 1]++;
      // Das Teil liegt immer rechts der Laufrichtung.
      assert.equal(s > 0 ? E.r : E.l, i);
    }));
    net.edges.forEach((E, e) => assert.equal(uses[e], E.border ? 1 : 2));
  }
});

test('Umrisse sind geschlossen, ohne Selbstschnitt, Flächen ergeben die Puzzlefläche', () => {
  for (const extras of EXTRAS)
    for (let seed = 1; seed <= SEEDS; seed++) {
      const n = [12, 24, 49, 100, 200, 300][seed % 6];
      const [w, h] = [[1800, 1200], [1200, 1800], [2048, 945], [1500, 1500]][seed % 4];
      const net = cut({ w, h, n, seed, extras });
      let sum = 0, min = Infinity;
      for (let i = 0; i < net.n; i++) {
        const poly = piecePolygon(net, i);
        const a = polygonArea(poly);
        assert.ok(a > 0, 'Umlauf im Uhrzeigersinn');
        sum += a; min = Math.min(min, a);
        assert.equal(selfCrossings(poly), 0, `Selbstschnitt seed=${seed} Teil ${i} ${JSON.stringify(extras)}`);
      }
      const F = net.frame;
      if (!extras.randVerborgen) assert.ok(Math.abs(sum - F.w * F.h) < 1e-6 * F.w * F.h, 'Flächensumme');
      else assert.ok(Math.abs(sum - F.w * F.h) < 0.05 * F.w * F.h, 'Flächensumme mit Profilen am Rand');
      assert.ok(min >= 0.3 * (sum / net.n), 'kleinstes Teil ≥ 30 % der mittleren Fläche');
    }
});

test('Kanten verschiedener Teile schneiden sich nie', () => {
  for (const extras of EXTRAS) {
    const net = cut({ w: 2048, h: 1536, n: 300, seed: 99, extras });
    const polys = Array.from({ length: net.n }, (_, i) => piecePolygon(net, i));
    // Stichprobe: Nachbarn im Raster prüfen (andere Teile sind zu weit weg).
    for (let i = 0; i < net.n; i++) {
      const p = net.pieces[i];
      for (const j of [i + 1, i + net.c, i + net.c + 1]) {
        if (j >= net.n) continue;
        assert.equal(crossings(polys[i], polys[j]), 0, `Teile ${i} und ${j}`);
      }
      assert.ok(p.cx > 0 && p.cy > 0);
    }
  }
});

test('Gleicher Startwert ergibt gleiche Teile, anderer Startwert andere', () => {
  const a = cut({ w: 2048, h: 1536, n: 100, seed: 123 });
  const b = cut({ w: 2048, h: 1536, n: 100, seed: 123 });
  const c = cut({ w: 2048, h: 1536, n: 100, seed: 124 });
  assert.equal(netHash(a), netHash(b));
  assert.notEqual(netHash(a), netHash(c));
});

// Feste Prüfsummen je Generator-Version (spiel.md, 3.2 und 10). Ändert sich eine, muss gen steigen.
// Neu erzeugen nur mit Absicht: node tools/golden.mjs
export { GOLDEN_CASES } from './golden-cases.js';
import { GOLDEN_CASES } from './golden-cases.js';

test('Prüfsummen der Generator-Version 1 bleiben gleich', async () => {
  const { default: golden } = await import('./golden.json', { with: { type: 'json' } });
  for (const g of GOLDEN_CASES) {
    const net = cut({ w: g.w, h: g.h, n: g.n, seed: g.seed, extras: g.extras });
    assert.equal(net.gen, 1);
    assert.equal(netHash(net), golden[g.key], g.key);
  }
});

test('Ströme sind unabhängig und gleichmäßig', () => {
  const a = stream(5, 'kanten'), b = stream(5, 'knoten');
  assert.notEqual(a(), b());
  const r = stream(1, 'x');
  let sum = 0;
  for (let i = 0; i < 100000; i++) { const x = r(); assert.ok(x >= 0 && x < 1); sum += x; }
  assert.ok(Math.abs(sum / 100000 - 0.5) < 0.01);
});

test('Generator nutzt keine verbotenen Funktionen', async () => {
  const fs = await import('node:fs');
  const files = ['src/cut/index.js', 'src/cut/geom.js', 'src/cut/layout.js', 'src/cut/rng.js',
    ...fs.readdirSync('src/cut/patterns').map((f) => `src/cut/patterns/${f}`)];
  for (const f of files) {
    const code = fs.readFileSync(f, 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    for (const bad of ['Math.random', 'Math.sin', 'Math.cos', 'Math.tan', 'Math.atan', 'Math.exp', 'Math.pow', 'Math.log', '**'])
      assert.ok(!code.includes(bad), `${f} nutzt ${bad}`);
  }
});

test('1000 Teile in unter 2 s (Node)', () => {
  const t0 = performance.now();
  const net = cut({ w: 2048, h: 1536, n: 1000, seed: 5 });
  assert.equal(net.n, 999);
  assert.ok(performance.now() - t0 < 2000);
});

function selfCrossings(poly) {
  const n = poly.length / 2;
  let c = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const i2 = (i + 1) % n, j2 = (j + 1) % n;
      if (segmentsCross(poly[2 * i], poly[2 * i + 1], poly[2 * i2], poly[2 * i2 + 1],
        poly[2 * j], poly[2 * j + 1], poly[2 * j2], poly[2 * j2 + 1])) c++;
    }
  return c;
}

function crossings(p, q) {
  const n = p.length / 2, m = q.length / 2;
  let c = 0;
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    for (let j = 0; j < m; j++) {
      const j2 = (j + 1) % m;
      if (segmentsCross(p[2 * i], p[2 * i + 1], p[2 * i2], p[2 * i2 + 1], q[2 * j], q[2 * j + 1], q[2 * j2], q[2 * j2 + 1])) c++;
    }
  }
  return c;
}

test('Prüfung greift: zu große Nasen werden neu gewürfelt, verkleinert oder ersetzt', async () => {
  const { PATTERNS } = await import('../src/cut/index.js');
  const k = PATTERNS.klassisch;
  // Testmuster mit dreifach großen Nasen, die sich oft treffen.
  PATTERNS.riesig = { ...k, id: 'riesig', profile: (e, rng, o) => k.profile(e, rng, { ...o, scale: o.scale * 2.2 }) };
  try {
    const net = cut({ w: 1600, h: 1200, n: 100, seed: 3, pattern: 'riesig' });
    assert.ok(net.stats.retries > 0, 'es gab Wiederholungen');
    const polys = Array.from({ length: net.n }, (_, i) => piecePolygon(net, i));
    for (let i = 0; i < net.n; i++) {
      assert.equal(selfCrossings(polys[i]), 0, `Selbstschnitt Teil ${i}`);
      for (const j of [i + 1, i + net.c, i + net.c + 1, i + net.c - 1])
        if (j < net.n && j !== i) assert.equal(crossings(polys[i], polys[j]), 0, `Teile ${i} und ${j}`);
    }
  } finally { delete PATTERNS.riesig; }
});
