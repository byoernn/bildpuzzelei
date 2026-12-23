// E2E (spiel.md, 5.5 und 6.10): Ergebnis nennt Teile, Zeit und Zusätze; ✕ und Escape schließen und zeigen das Bild;
// „Nochmal mit anderen Schnitten“ legt genau ein neues Puzzle mit gleichen Einstellungen an.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8101, base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const solve = async () => {
    await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
    await page.evaluate(() => { const { table: T, view } = window.__bp; T.solveAllBut(0); view.finish(); });
    await page.waitForSelector('.ergebnis');
  };
  await page.goto(`${base}/?test#/neu/motiv/wiesenblumen`);
  await page.click('[data-n="24"]');
  await page.check('input[data-x=drehen]');
  await page.click('[data-act=go]');
  await solve();
  const text = await page.textContent('.ergebnis .dialog');
  assert.match(text, /\d+ Teile in \d+:\d\d/);
  assert.match(text, /Drehen/, `Zusätze im Ergebnis: ${text}`);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.act), 'again', 'Fokus auf dem Hauptknopf');
  assert.equal(await page.getAttribute('.ergebnis [data-act=close]', 'aria-label'), 'Schließen und Bild ansehen');

  // Escape schließt
  await page.keyboard.press('Escape');
  assert.equal(await page.$('.ergebnis'), null, 'Escape schließt');

  // Neu laden: Ergebnis erscheint wieder; „Nochmal“ mit Doppeltipp legt genau ein Puzzle an
  await page.reload();
  await page.waitForSelector('.ergebnis');
  const before = await page.evaluate(async () => (await new Promise((r) => { const q = indexedDB.open('bildpuzzelei'); q.onsuccess = () => { const tx = q.result.transaction('puzzle'); const c = tx.objectStore('puzzle').count(); c.onsuccess = () => r(c.result); }; })));
  await page.dblclick('.ergebnis [data-act=again]');
  await page.waitForFunction((old) => !location.hash.includes(old), (await page.evaluate(() => location.hash)).split('/')[2]);
  await page.waitForFunction(() => window.__bp && !document.querySelector('.ergebnis'), null, { timeout: 30000 });
  const after = await page.evaluate(async () => (await new Promise((r) => { const q = indexedDB.open('bildpuzzelei'); q.onsuccess = () => { const tx = q.result.transaction('puzzle'); const c = tx.objectStore('puzzle').count(); c.onsuccess = () => r(c.result); }; })));
  assert.equal(after, before + 1, 'genau ein neues Puzzle');
  const rec = await page.evaluate(() => ({ n: window.__bp.rec.n, drehen: window.__bp.rec.extras.drehen }));
  assert.deepEqual(rec, { n: 24, drehen: true }, 'gleiche Einstellungen');

  // ✕ schließt
  await solve();
  await page.click('.ergebnis [data-act=close]');
  assert.equal(await page.$('.ergebnis'), null);
  assert.deepEqual(errors, []);
  console.log('ergebnis: ok');
} finally {
  await browser.close();
  server.kill();
}
