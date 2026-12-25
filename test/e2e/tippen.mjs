// E2E (spiel.md, 6.3): Ein Tipp direkt nach einem schnellen Wisch kommt an; Doppeltipp auf leeren Tisch zeigt alles.
// Aufruf: node test/e2e/tippen.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const port = 8095, base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch();
let failed = false;
try {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'de-DE' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const tap = async (x, y) => { await touch('touchStart', x, y); await p.waitForTimeout(30); await touch('touchEnd'); };
  /** Wischt 5-mal schnell ab (x, y) nach links und tippt jeweils sofort auf den Knopf. Gibt die Zahl der Klicks zurück. */
  const clicks = async (sel, x, y) => {
    await p.evaluate((s) => { window.n = 0; document.querySelector(s).addEventListener('click', () => window.n++); }, sel);
    const r = await p.locator(sel).boundingBox();
    for (let i = 0; i < 5; i++) {
      await touch('touchStart', x, y);
      for (let k = 1; k <= 6; k++) { await touch('touchMove', x - k * 30, y); await p.waitForTimeout(8); }
      await touch('touchEnd');
      await tap(r.x + r.width / 2, r.y + r.height / 2);
      await p.waitForTimeout(450);
    }
    return p.evaluate(() => window.n);
  };

  // Zuschnitt
  await p.goto(`${base}/?test#/neu/motiv/wiesenblumen`);
  await p.waitForSelector('[data-n="100"]');
  const c = await p.locator('canvas').first().boundingBox();
  assert.equal(await clicks('[data-n="100"]', c.x + c.width * 0.7, c.y + c.height / 2), 5, 'Zuschnitt: jeder Tipp zählt');

  // Tisch
  await p.locator('[data-n="100"]').tap(); await p.locator('[data-act=go]').tap();
  await p.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  await p.waitForTimeout(200);
  assert.equal(await clicks('[data-act=lens]', 300, 650), 5, 'Tisch: jeder Tipp zählt');

  // Doppeltipp auf leeren Tisch zeigt alles, zwei langsame Tipps nicht
  const view = () => p.evaluate(() => ({ ...window.__bp.view.dr.view }));
  await p.evaluate(() => window.__bp.view.fitAll()); await p.waitForTimeout(600);
  const all = await view();
  const move = () => p.evaluate(() => { const { view } = window.__bp; view.dr.view.zoom *= 2; view.dirty = true; });
  await move(); await tap(200, 640); await p.waitForTimeout(500); await tap(200, 640); await p.waitForTimeout(600);
  assert.ok((await view()).zoom > all.zoom * 1.5, 'zwei langsame Tipps ändern nichts');
  await p.waitForTimeout(400);
  await tap(200, 640); await p.waitForTimeout(80); await tap(204, 643); await p.waitForTimeout(700);
  assert.ok(Math.abs((await view()).zoom / all.zoom - 1) < 0.01, 'Doppeltipp zeigt alles');
  assert.deepEqual(errors, []);
  console.log('tippen: ok');
} catch (e) { console.error(e); failed = true; } finally { await b.close(); server.kill(); }
process.exit(failed ? 1 : 0);
