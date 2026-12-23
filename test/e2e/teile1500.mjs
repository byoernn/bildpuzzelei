// E2E (spiel.md, 3.3, B18): 1500 Teile nur auf Tablet und Desktop. Handy: kein Knopf, eigene Zahl bis 1000.
// Desktop: Knopf 1500, das Puzzle schneidet und zeigt den Tisch mit Bereichen 5 × 5.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8099, base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

const browser = await chromium.launch();
try {
  for (const [dev, big] of [['Pixel 7', false], ['iPad Mini', true], ['Desktop Chrome', true]]) {
    const ctx = await browser.newContext({ ...devices[dev], locale: 'de-DE' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}/?test#/neu/motiv/wiesenblumen`);
    await page.waitForSelector('[data-n="1000"]');
    assert.equal(!!(await page.$('[data-n="1500"]')), big, `${dev}: Knopf 1500`);
    assert.equal(await page.getAttribute('.eigene input', 'max'), big ? '1500' : '1000', `${dev}: eigene Zahl`);
    if (dev === 'Desktop Chrome') {
      await page.click('[data-n="1500"]');
      const echt = await page.textContent('.echt');
      const n = +echt.match(/\d+/)[0];
      assert.ok(n > 1400 && n < 1600, `echte Zahl ${echt}`);
      await page.click('[data-act=go]');
      await page.waitForFunction(() => window.__bp, null, { timeout: 60000 });
      const s = await page.evaluate(() => ({ n: window.__bp.table.n, tray: window.__bp.table.tray.length }));
      assert.equal(s.n, n); assert.equal(s.tray, n, 'alle Teile in der Ablage');
    }
    assert.deepEqual(errors, [], dev);
    await ctx.close();
  }
  console.log('teile1500: ok');
} finally {
  await browser.close();
  server.kill();
}
