// E2E (spiel.md, 6.5c): Linse beim Ziehen kleiner Teile, Knopf schaltet sie, Ansicht bleibt gleich.
// Aufruf: node test/e2e/linse.mjs [Ordner für Bilder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const port = 8094, base = `http://localhost:${port}`, shots = process.argv[2];
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch();
let failed = false;
try {
  for (const [width, height, n] of [[390, 844, 300], [844, 390, 300], [360, 640, 1000]]) {
    const size = `${width}x${height}`, portrait = height > width;
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'de-DE' });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const open = async (k) => {
      await p.goto(`${base}/?test#/neu/motiv/wiesenblumen`); await p.reload();
      await p.locator(`[data-n="${k}"]`).tap(); await p.locator('[data-act=go]').tap();
      await p.waitForFunction(() => window.__bp, null, { timeout: 40000 });
      await p.waitForTimeout(200);
    };
    await open(n);
    const cdp = await ctx.newCDPSession(p);
    const touch = (type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [{ x: pt[0], y: pt[1] }] : [] });
    const state = () => p.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const { dr } = window.__bp.view, L = dr.lens;
      return { lens: L && { k: L.k, hide: L.hide, side: L.side }, view: JSON.stringify(dr.view), W: dr.W, area: JSON.stringify(dr.area) };
    });
    const pull = async (to) => {
      const from = await p.evaluate(() => window.__bp.view.dr.cellCenter(1));
      await touch('touchStart', from);
      for (let i = 1; i <= 10; i++) await touch('touchMove', [from[0] + ((to[0] - from[0]) * i) / 10, from[1] + ((to[1] - from[1]) * i) / 10]);
    };
    // Der Tisch ist fast gelegt, damit die Linse etwas zu zeigen hat
    await p.evaluate(() => { const { table: T, view } = window.__bp; T.solveAllBut(12); view.updateTray(); view.fitAll(); view.dr.dropLayer(); view.dirty = true; });
    const s0 = await state(), mid = portrait ? [width * 0.62, height * 0.55] : [380, 300];
    assert.equal(s0.lens, null);
    await pull(mid); await p.waitForTimeout(200);
    let s = await state();
    assert.ok(s.lens?.k > 1.4 && !s.lens.hide, `${size}: Linse da ${JSON.stringify(s.lens)}`);
    assert.deepEqual([s.view, s.W, s.area], [s0.view, s0.W, s0.area], `${size}: Ansicht bleibt`);
    if (shots) await p.screenshot({ path: `${shots}/linse-${size}.png` });
    // Zeichenzeit mit Linse
    const ms = await p.evaluate(() => { const { dr } = window.__bp.view, l = []; for (let i = 0; i < 40; i++) { const t = performance.now(); dr.drawDrag(); l.push(performance.now() - t); } return l.sort((a, b) => a - b)[20]; });
    console.log(`${size}, ${n} Teile: ${ms.toFixed(1)} ms je Bild beim Ziehen mit Linse`);
    assert.ok(ms < 8, `${size}: Zeichenzeit ${ms}`);
    // Oben weicht sie zur Seite aus
    await touch('touchMove', [mid[0], portrait ? 190 : 130]); await p.waitForTimeout(300);
    if (shots) await p.screenshot({ path: `${shots}/linse-oben-${size}.png` });
    // Über der Ablage ausgeblendet, nach dem Loslassen weg
    const R = await p.evaluate(() => window.__bp.view.dr.trayRect);
    await touch('touchMove', [R.x + 46, R.y + 46]);
    assert.equal((await state()).lens.hide, true, `${size}: über der Ablage aus`);
    await touch('touchEnd');
    assert.equal((await state()).lens, null, `${size}: nach dem Loslassen weg`);

    // Knopf: im Bild, frei, schaltet und merkt sich den Stand
    const btn = p.locator('[data-act=lens]');
    const boxes = await p.evaluate(() => [...document.querySelectorAll('.leiste button:not([hidden]), .hud')].map((x) => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    for (const [i, a] of boxes.entries()) {
      assert.ok(a[0] >= 0 && a[2] <= width, `${size}: Knopf ${i} im Bild`);
      for (const c of boxes.slice(i + 1)) assert.ok(a[2] <= c[0] || c[2] <= a[0] || a[3] <= c[1] || c[3] <= a[1], `${size}: Knöpfe frei`);
    }
    assert.equal(await btn.getAttribute('aria-pressed'), 'true');
    await btn.tap();
    assert.equal(await btn.getAttribute('aria-pressed'), 'false');
    await pull(mid);
    assert.equal((await state()).lens, null, `${size}: aus heißt aus`);
    await touch('touchEnd');
    if (n === 300 && portrait) {
      await open(24);
      assert.equal(await btn.getAttribute('aria-pressed'), 'false', 'Einstellung bleibt nach dem Neuladen');
      await btn.tap();
      await pull(mid);
      assert.equal((await state()).lens, null, 'große Teile: keine Linse');
      await touch('touchEnd');
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log('linse: ok');
} catch (e) { console.error(e); failed = true; } finally { await b.close(); server.kill(); }
process.exit(failed ? 1 : 0);
