// E2E (spiel.md, 6.9): Info zeigt die Version. Wartet eine neue Version des Service Workers,
// erscheint „Neue Version laden“; der Knopf aktiviert sie sofort und lädt die Seite neu.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8098, base = `http://localhost:${port}/`;
const dir = mkdtempSync(join(tmpdir(), 'bp-update-')), extra = join(dir, 'extra.js'), alt = join(dir, 'alt.txt');
writeFileSync(extra, '');
writeFileSync(alt, '');
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port), SW_EXTRA: extra, SW_ALT: alt }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?sw#/info`);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const { VERSION } = await import('../../src/version.js');
  assert.match(await page.textContent('.version'), new RegExp(`Version ${VERSION.replace(/\./g, '\\.')}`));
  assert.equal(!!(await page.$('[data-act=update]')), false, 'ohne neue Version kein Knopf');

  // Halb verteilter Deploy: neue sw.js, aber eine Datei in alter Fassung. Die bisherige Version bleibt.
  writeFileSync(alt, '/src/version.js');
  writeFileSync(extra, '\n// halb verteilt\n');
  const mixed = await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => new Promise((ok) => {
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state !== 'installing') ok(w.state); }); });
    r.update().catch(() => {});
  })));
  assert.equal(mixed, 'redundant', 'gemischte Dateien werden verworfen');
  writeFileSync(alt, '');

  // Neue Version auf dem Server: Info fragt nach und bietet den Knopf an
  writeFileSync(extra, '\n// neue Version\n');
  const old = await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).active.scriptURL);
  await page.reload();
  await page.waitForSelector('[data-act=update]', { timeout: 15000 });
  await Promise.all([page.waitForEvent('load'), page.click('[data-act=update]')]);
  await page.waitForSelector('main.info');
  const st = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { waiting: !!r.waiting, ctl: !!navigator.serviceWorker.controller }; });
  assert.ok(st.ctl && !st.waiting, `neue Version aktiv: ${JSON.stringify(st)}`);
  assert.ok(old);
  assert.equal(!!(await page.$('[data-act=update]')), false, 'Knopf nach dem Laden weg');
  assert.deepEqual(errors, []);
  console.log('update: ok');
} finally {
  await browser.close();
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
