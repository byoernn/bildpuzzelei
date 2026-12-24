// E2E (spiel.md, 6.3, 6.2): Randverschieben unabhängig von der Bildrate, Schleife übersteht Fehler, Abstand zur Systemleiste.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const port = 8107, base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch();
try {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'de-DE' })).newPage();
  await p.goto(`${base}/?test#/neu/motiv/wiesenblumen`);
  await p.locator('[data-n="100"]').tap();
  await p.locator('[data-act=go]').tap();
  await p.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  await p.waitForTimeout(200);

  // Schleife von Hand takten: gleiche Zeit, verschiedene Bildraten
  const way = await p.evaluate(() => {
    const { view, table: T } = window.__bp, dr = view.dr;
    cancelAnimationFrame(view.raf);
    const run = (fps) => {
      const q = T.tray[0];
      dr.view.zoom = 1; dr.view.x = 0;
      T.takeFromTray(q, 300, 300);
      view.startDrag(T.group[q], 380, 300);
      view.edge = [1, 0]; view.edgeSince = 1;
      let now = 1e6;
      view.lastTick = now;
      const x0 = dr.view.x, g0 = T.gx[T.group[q]];
      for (let i = 0; i < fps; i++) { now += 1000 / fps; view.frame(now); }
      const d = dr.view.x - x0, g = T.gx[T.group[q]] - g0;
      view.edge = null; view.mode = null; dr.lift = null;
      T.putInTray(T.group[q]);
      return [d, g];
    };
    const out = [30, 60, 120].map(run);
    view.lastTick = performance.now(); view.raf = requestAnimationFrame(view.loop);
    return out;
  });
  console.log('Rand, 1 s bei 30, 60, 120 Bildern:', way.map((w) => Math.round(w[0])).join(', '), 'px');
  for (const [d, g] of way) { assert.ok(Math.abs(d - 480) < 1, `Weg ${d}`); assert.ok(Math.abs(d - g) < 1e-6, 'Teil bleibt unter dem Finger'); }

  // Ein Fehler beim Zeichnen: Danach geht es weiter
  const ok = await p.evaluate(async () => {
    const { view } = window.__bp, dr = view.dr, draw = dr.draw.bind(dr);
    let n = 0;
    dr.draw = () => { if (n++ === 0) throw new Error('Testfehler'); draw(); };
    view.dirty = true;
    await new Promise((r) => setTimeout(r, 100));
    view.dirty = true;
    await new Promise((r) => setTimeout(r, 100));
    return n;
  });
  assert.ok(ok >= 2, `Schleife steht nach einem Fehler (${ok})`);

  // iPhone: Teile liegen über der Systemleiste, die Fläche der Ablage reicht bis zum Rand
  const y = await p.evaluate(() => {
    const { view } = window.__bp, dr = view.dr, before = dr.cellCenter(0)[1];
    document.querySelector('.ablage').style.paddingBottom = '34px';
    view.resize();
    const R = dr.trayRect;
    return { up: before - dr.cellCenter(0)[1], bottom: R.y + R.h, H: dr.H };
  });
  assert.equal(y.up, 34, 'Teile rücken um den Abstand nach oben');
  assert.equal(y.bottom, y.H);
  assert.match(await p.evaluate(() => [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r.selectorText === '.ablage').map((r) => r.cssText).join()), /safe-area-inset-bottom/);
} finally { await b.close(); server.kill(); }
console.log('robust: ok');
