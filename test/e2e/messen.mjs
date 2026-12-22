// E2E (spiel.md, 4.4): Messseite #/messen läuft durch, füllt alle Werte, lädt einmal neu und sendet Messwerte an die Diagnose.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8084, base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE' });
  const sent = [];
  await ctx.route('**/api/v1/diag', async (route) => {
    sent.push(JSON.parse(route.request().postData()));
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"accepted":1,"rejected":0}' });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${base}/#/messen`);
  await page.click('[data-act=messen]');
  await page.waitForSelector('.messen .status:has-text("Fertig")', { timeout: 120000 });
  const vals = await page.$$eval('.messwerte tbody tr', (rows) => rows.map((r) => [r.querySelector('th').textContent, r.children[1].textContent, r.className]));
  console.log(vals.map((v) => v.join(' | ')).join('\n'));
  for (const [name, v] of vals) if (!/JS-Speicher/.test(name)) assert.notEqual(v, '–', `${name} hat einen Wert`);
  assert.ok(await page.$('#diag-band'), 'Diagnose läuft');
  // Nach dem Neuladen schickt die Seite die Einträge spätestens beim nächsten Versand
  await page.waitForTimeout(11000);
  const recs = sent.flatMap((s) => s.resourceLogs[0].scopeLogs[0].logRecords);
  const names = recs.map((r) => r.attributes.find((a) => a.key === 'truegames.metric.name')?.value?.stringValue).filter(Boolean);
  for (const k of ['bench.cut100', 'bench.cut500', 'bench.pan', 'bench.drag', 'bench.start']) assert.ok(names.includes(k), `Messwert ${k} gesendet`);
  assert.ok(recs.some((r) => r.body?.stringValue?.startsWith('kerne=')), 'Geräteangaben gesendet');
  assert.deepEqual(errors, []);
  console.log('messen: ok');
} finally {
  await browser.close();
  server.kill();
}
