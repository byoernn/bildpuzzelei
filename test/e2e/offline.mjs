// E2E (spiel.md, 10): Nach dem ersten Besuch startet das Spiel ohne Netz,
// und ein neues Puzzle mit Startmotiv lässt sich schneiden und spielen.
// Aufruf: node test/e2e/offline.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8097, base = `http://localhost:${port}/`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

let failed = false;
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // Erster Besuch: Service Worker installiert sich und füllt den Cache
  await page.goto(`${base}?sw`);
  const cached = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const keys = await caches.keys();
    const c = await caches.open(keys.find((k) => k.startsWith('bildpuzzelei-')));
    return { active: !!reg.active, n: (await c.keys()).length };
  });
  assert.ok(cached.active);
  assert.ok(cached.n > 40, `Dateien im Cache: ${cached.n}`);
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  assert.equal(manifest.display, 'standalone');

  // Ohne Netz: Server weg und Browser offline
  server.kill();
  await ctx.setOffline(true);
  await page.goto(`${base}?test#/`);
  await page.waitForSelector('.held');
  await page.click('a.kachel[href^="#/neu/motiv/"] >> nth=1');
  await page.waitForSelector('[data-n="12"]');
  await page.click('[data-n="12"]');
  await page.click('[data-act=go]');
  await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  assert.equal(await page.evaluate(() => window.__bp.table.n), 12);

  // Neu laden ohne Netz: Stand bleibt
  await page.reload();
  await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  const prog = await page.evaluate(() => JSON.parse(localStorage.getItem('truegames.progress')));
  assert.equal(prog.v, 1);
  assert.equal(prog.achievements.length, 7);
  assert.deepEqual(errors, []);
  console.log('offline: ok');
} catch (e) { console.error(e); failed = true; }
finally { await browser.close(); server.kill(); }
process.exit(failed ? 1 : 0);
