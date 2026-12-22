// E2E (spiel.md, 6.8): Diagnose aus = kein Versand; einschalten unter Info und mit ?diag=1; Band, Versand,
// Einträge des Spiels ohne Bilddaten, Datei speichern, Übergabe an die TrueGames-App, Beenden.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8083, base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

/** Fängt POST /api/v1/diag ab wie der Worker und merkt sich die Sendungen. */
async function catchDiag(ctx) {
  const sent = [];
  await ctx.route('**/api/v1/diag', async (route) => {
    const body = JSON.parse(route.request().postData());
    sent.push(body);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ run: 'X', accepted: 1, rejected: 0 }) });
  });
  return sent;
}
const records = (sent) => sent.flatMap((s) => s.resourceLogs[0].scopeLogs[0].logRecords);
const attr = (r, k) => r.attributes.find((a) => a.key === k)?.value;
const event = (r) => r.attributes.find((a) => a.key === 'event.name')?.value?.stringValue;

async function newPuzzle(page, n = 24) {
  await page.goto(`${base}/?test#/neu/motiv/wiesenblumen`);
  await page.waitForSelector(`[data-n="${n}"]`);
  await page.click(`[data-n="${n}"]`);
  await page.click('[data-act=go]');
  await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
}

let failed = false;
const browser = await chromium.launch();
try {
  // 1. Aus: Ein ganzes Puzzle sendet nichts
  const ctx0 = await browser.newContext({ locale: 'de-DE' });
  const sent0 = await catchDiag(ctx0);
  const p0 = await ctx0.newPage();
  await newPuzzle(p0);
  await p0.evaluate(() => { const { table: T, view } = window.__bp; T.solveAllBut(0); view.finish(); });
  await p0.waitForSelector('.ergebnis');
  await p0.goto(`${base}/?test#/info`);
  await p0.waitForSelector('#diag-toggle');
  assert.equal(await p0.isChecked('#diag-toggle'), false);
  assert.equal(await p0.locator('#diag-band').count(), 0);
  assert.equal(sent0.length, 0, 'aus: nichts gesendet');
  assert.equal(await p0.evaluate(() => localStorage.getItem('truegames.diag.v1')), null);
  await ctx0.close();

  // 2. Einschalten unter Info: Band, Lauf-ID, Versand, Einträge des Spiels
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE', acceptDownloads: true });
  const sent = await catchDiag(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/?test#/info`);
  await page.check('#diag-toggle');
  await page.waitForSelector('#diag-band');
  const run = (await page.textContent('#diag-band')).match(/·\s*([2-9A-HJKMNP-Z]{10})/)?.[1];
  assert.ok(run, 'Lauf-ID im Band');
  await page.waitForTimeout(300);
  assert.ok(sent.length >= 1, 'sofort gesendet');
  const res = Object.fromEntries(sent[0].resourceLogs[0].resource.attributes.map((a) => [a.key, Object.values(a.value)[0]]));
  assert.equal(res['service.name'], 'bildpuzzelei');
  assert.equal(res['truegames.run'], run);
  assert.match(res['service.version'], /^\d+\.\d+\.\d+$/);
  assert.ok(records(sent).some((r) => event(r) === 'diag.start'));

  // Puzzle mit Band: Tisch beginnt unter dem Band, Einträge puzzle.start und puzzle.build
  await newPuzzle(page);
  assert.ok(await page.evaluate(() => document.querySelector('.tisch').getBoundingClientRect().top >= 36), 'Tisch unter dem Band');
  await page.evaluate(() => { setTimeout(() => { throw new Error('Testfehler https://x.test/a?geheim=1'); }, 0); });
  await page.waitForTimeout(100);
  await page.evaluate(() => { const { table: T, view } = window.__bp; T.solveAllBut(0); view.finish(); });
  await page.waitForSelector('.ergebnis');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('truegames.diag.v1')));
  const ev = stored.records.map(event);
  for (const e of ['puzzle.start', 'metric', 'puzzle.done', 'js.error']) assert.ok(ev.includes(e), `Eintrag ${e}: ${ev}`);
  const text = JSON.stringify(stored);
  assert.ok(!text.includes('geheim'), 'Query geschwärzt');
  assert.ok(!/blob:|data:image|wiesenblumen/.test(text), 'keine Bilddaten oder Bildnamen');
  const start = stored.records.find((r) => event(r) === 'puzzle.start');
  assert.match(start.body.stringValue, /^n=24 muster=klassisch .*bild=motiv$/);

  // Neuladen: Lauf läuft weiter; Datei speichern; Beenden
  await page.reload();
  await page.waitForSelector('#diag-band');
  assert.ok((await page.textContent('#diag-band')).includes(run));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#diag-band [data-diag=save]')]);
  assert.equal(dl.suggestedFilename(), `truegames-diag-bildpuzzelei-${run}.json`);
  await page.goto(`${base}/?test#/info`);
  await page.waitForSelector('#diag-toggle');
  assert.equal(await page.isChecked('#diag-toggle'), true);
  await page.click('#diag-band [data-diag=stop]');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#diag-band').count(), 0);
  assert.equal(await page.isChecked('#diag-toggle'), false, 'Schalter folgt');
  assert.equal(await page.evaluate(() => localStorage.getItem('truegames.diag.v1')), null, 'Puffer gelöscht');
  assert.deepEqual(errors.filter((e) => !e.includes('Testfehler')), []);
  await ctx.close();

  // 3. TrueGames-App: ?diag=1 fragt nach, Einträge gehen an window.TrueGames
  const ctx2 = await browser.newContext({ locale: 'de-DE' });
  await catchDiag(ctx2);
  await ctx2.addInitScript(() => { window.__msgs = []; window.TrueGames = { apiVersion: 1, postMessage: (m) => window.__msgs.push(JSON.parse(m)) }; });
  const p2 = await ctx2.newPage();
  p2.on('dialog', (d) => d.accept());
  await p2.goto(`${base}/?diag=1#/`);
  await p2.waitForSelector('#diag-band');
  assert.ok(!(await p2.evaluate(() => location.search)).includes('diag'), '?diag=1 entfernt');
  await p2.click('#diag-band [data-diag=save]');
  const msgs = await p2.evaluate(() => window.__msgs);
  assert.ok(msgs.length && msgs.every((m) => m.type === 'diag') && msgs.flatMap((m) => m.records).some((r) => event(r) === 'diag.start'));
  await ctx2.close();
  console.log('diag: ok');
} catch (e) { console.error(e); failed = true; }
finally { await browser.close(); server.kill(); }
process.exit(failed ? 1 : 0);
