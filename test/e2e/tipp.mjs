// E2E (spiel.md, 6.5a): Tipp per Knopf und Taste H, Ablage scrollt zum Teil, Ansage, Zählung im Ergebnis,
// kein Erfolg „ohne Tipp“ nach einem Tipp. Aufruf: node test/e2e/tipp.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8092, base = `http://localhost:${port}/?test`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

let failed = false;
const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/neu/motiv/herbstfluss`);
  await page.waitForSelector('[data-n="100"]');
  await page.click('[data-n="100"]');
  await page.click('[data-act=go]');
  await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });

  // 1. Leerer Rahmen: Tipp zeigt eine Ecke in der Ablage, die Ablage scrollt zu ihr
  await page.click('[data-act=hint]');
  let s = await page.evaluate(() => {
    const { view, net, table: t } = window.__bp, p = view.dr.hint.p;
    const corner = net.pieces[p].edges.filter((e) => net.edges[Math.abs(e) - 1].border).length >= 2;
    const k = view.dr.trayItems().indexOf(p), R = view.dr.trayRect;
    const along = 4 + k * 84 + 42 - view.dr.trayScroll;
    return { p, corner, inTray: !!t.inTray[p], visible: along > 0 && along < R.w, live: view.live.textContent };
  });
  assert.ok(s.corner && s.inTray && s.visible, JSON.stringify(s));
  assert.match(s.live, /Reihe \d+, Spalte \d+/);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test/e2e/out-tipp.png' });

  // 2. Teil einsetzen, dann Taste H: Nachbar eines Teils im Rahmen
  const placed = s.p;
  await page.evaluate((p) => { const { table: t } = window.__bp; t.takeFromTray(p, 0, 0); const g = t.group[p]; t.gx[g] = 0; t.gy[g] = 0; t.drop(g, 1); }, placed);
  await page.evaluate(() => { window.__bp.view.touched = null; });
  await page.keyboard.press('h');
  s = await page.evaluate((q) => { const { view, table: t } = window.__bp; return { p: view.dr.hint.p, nb: t.nb[view.dr.hint.p].includes(q) }; }, placed);
  assert.ok(s.nb, `Tipp ${s.p} grenzt nicht an ${placed}`);

  // 3. Lösen: Ergebnis nennt 2 Tipps, Erfolg „ohne Tipp“ bleibt gesperrt
  await page.evaluate(() => { const { table: t, view } = window.__bp; t.solveAllBut(0); view.finish(); });
  await page.waitForSelector('.ergebnis', { timeout: 5000 });
  assert.match(await page.textContent('.ergebnis'), /mit 2 Tipps/);
  const prog = await page.evaluate(() => JSON.parse(localStorage.getItem('truegames.progress')));
  assert.equal(prog.achievements.find((a) => a.id === 'ohne_tipp').unlockedAt, null);
  assert.ok(prog.achievements.find((a) => a.id === 'teile_100').unlockedAt);
  assert.deepEqual(errors, []);
  console.log('tipp: ok');
} catch (e) { console.error(e); failed = true; }
finally { await browser.close(); server.kill(); }
process.exit(failed ? 1 : 0);
