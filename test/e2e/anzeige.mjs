// E2E (spiel.md, 6.6): Anzeige von Zeit und Teilen am Platz. Zeit läuft, hält bei Menü und im Hintergrund an;
// Antippen blendet aus und gilt nach dem Neuladen weiter; Screenreader-Text enthält die Werte; Format ab 1 Stunde.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8100, base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

const secs = (s) => { const p = s.split(/ · |\n/)[0].split(':').map(Number); return p.reduce((a, x) => a * 60 + x, 0); };
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/?test#/neu/motiv/wiesenblumen`);
  await page.click('[data-n="24"]');
  await page.click('[data-act=go]');
  await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  const hud = () => page.textContent('.hud');

  // Zeit läuft
  await page.waitForTimeout(2300);
  let t0 = secs(await hud());
  assert.ok(t0 >= 2, `Zeit läuft: ${await hud()}`);
  assert.match(await hud(), /^\d+:\d\d\n0 \/ 24$/, 'schmales Handy: zweizeilig');
  assert.match(await page.getAttribute('.hud', 'aria-label'), /^Zeit \d+:\d\d, 0 von 24 Teilen am Platz/);

  // Menü offen: Zeit steht
  await page.click('[data-act=menu]');
  t0 = secs(await hud());
  await page.waitForTimeout(2200);
  assert.equal(secs(await hud()), t0, 'Zeit steht bei offenem Menü');
  await page.click('.ueberlage .knopf.haupt');

  // Hintergrund: Zeit steht
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  t0 = secs(await hud());
  await page.waitForTimeout(2200);
  assert.equal(secs(await hud()), t0, 'Zeit steht im Hintergrund');
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(1300);
  assert.ok(secs(await hud()) > t0, 'Zeit läuft wieder');

  // Ausblenden gilt nach dem Neuladen weiter
  await page.click('.hud');
  assert.equal(await hud(), '·');
  assert.match(await page.getAttribute('.hud', 'aria-label'), /ausgeblendet/);
  await page.reload();
  await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  assert.equal(await hud(), '·', 'ausgeblendet nach Neuladen');
  await page.click('.hud');
  assert.match(await hud(), /\n0 \/ 24$/);

  // Format ab 1 Stunde
  const f = await page.evaluate(async () => { const m = await import('/src/ui/table-view.js'); return [m.formatTime(59_999), m.formatTime(3_723_000)]; });
  assert.deepEqual(f, ['0:59', '1:02:03']);
  assert.deepEqual(errors, []);
  console.log('anzeige: ok');
} finally {
  await browser.close();
  server.kill();
}
