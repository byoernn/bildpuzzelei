// E2E (spiel.md, 10): Startmotiv puzzeln mit echten Zeigergesten, Fortsetzen nach Neuladen, Fertig.
// Aufruf: node test/e2e/play.mjs  (braucht Playwright mit Chromium; startet den Server selbst)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8098, base = `http://localhost:${port}/?test`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

async function drag(page, [x0, y0], [x1, y1], out = null) {
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  // out: erst quer zur Ablage herausziehen, sonst scrollt die Ablage
  if (out) await page.mouse.move(x0 + out[0], y0 + out[1], { steps: 4 });
  else await page.mouse.move(x0 + (x1 - x0) * 0.1, y0 + (y1 - y0) * 0.1, { steps: 3 });
  await page.mouse.move(x1, y1, { steps: 12 });
  await page.mouse.up();
}

/** Bildschirmpunkt (Seite) des Mittelpunkts von Teil p, wenn es an der Stelle (tx, ty) auf dem Tisch läge. */
const screenOf = (page, tx, ty) => page.evaluate(([x, y]) => {
  const { view } = window.__bp, r = view.canvas.getBoundingClientRect();
  const [sx, sy] = view.dr.toScreen(x, y);
  return [sx + r.left, sy + r.top];
}, [tx, ty]);

async function run(name, ctxOpts) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'de-DE', ...ctxOpts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  await page.goto(base);
  await page.click('a.kachel[href^="#/neu/motiv/"] >> nth=0');
  await page.waitForSelector('.vorschau-gross canvas');
  await page.click('[data-n="100"]');
  await page.click('[data-act=go]');
  await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  await page.waitForTimeout(300);

  // 1. Erstes Teil der Ablage auf den Tisch ziehen und an seinen Platz im Rahmen legen
  const info = await page.evaluate(() => {
    const { table, view } = window.__bp, r = view.canvas.getBoundingClientRect(), dr = view.dr;
    const p = dr.trayItems()[0];
    const tr = dr.trayRect;
    const at = dr.portrait ? [tr.x + 4 + 42, tr.y + tr.h / 2] : [tr.x + tr.w / 2, tr.y + 4 + 42];
    return { p, start: [at[0] + r.left, at[1] + r.top], cx: table.cx[p], cy: table.cy[p], tray: table.tray.length, portrait: dr.portrait };
  });
  const target = await screenOf(page, info.cx, info.cy);
  await drag(page, info.start, target, info.portrait ? [0, -40] : [-40, 0]);
  let s = await page.evaluate(() => ({ tray: window.__bp.table.tray.length, placed: window.__bp.table.placed() }));
  assert.equal(s.tray, info.tray - 1, 'Teil kam aus der Ablage');
  assert.equal(s.placed, 1, 'Teil rastet im Rahmen ein');

  // 2. Ein Nachbarteil daneben ablegen, leicht versetzt: rastet am ersten Teil ein
  const nb = await page.evaluate((p) => window.__bp.table.nb[p].find((q) => window.__bp.table.inTray[q]), info.p);
  // Startplatz sichtbar und frei: unten links in der Tischfläche, unter der Leiste
  const from = await page.evaluate((q) => {
    const { table: t, view } = window.__bp, a = view.dr.area;
    const [x, y] = view.dr.toTable(a.w * 0.2, a.h * 0.8);
    t.takeFromTray(q, x, y); view.dirty = true;
    return [x, y];
  }, nb);
  await page.waitForTimeout(100);
  const to = await page.evaluate((q) => { const t = window.__bp.table; return [t.cx[q] + t.d * 0.08, t.cy[q] - t.d * 0.05]; }, nb);
  await drag(page, await screenOf(page, ...from), await screenOf(page, ...to));
  s = await page.evaluate(() => ({ placed: window.__bp.table.placed() }));
  assert.equal(s.placed, 2, 'Nachbar rastet ein');

  // 3. Neu laden: Stand bleibt
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  s = await page.evaluate(() => ({ placed: window.__bp.table.placed(), hud: document.querySelector('.hud').textContent }));
  assert.equal(s.placed, 2, 'Stand nach Neuladen');
  assert.match(s.hud, /2 \/ \d+/);

  // 4. Testhilfe löst bis auf 1 Teil, das letzte Teil per Geste fertig legen
  const last = await page.evaluate(() => {
    const { table, view } = window.__bp;
    table.solveAllBut(1);
    view.dr.trayFilter = 'alle'; view.dr.trayScroll = 0; view.dirty = true;
    const p = table.tray[0], tr = view.dr.trayRect, r = view.canvas.getBoundingClientRect();
    const at = view.dr.portrait ? [tr.x + 4 + 42, tr.y + tr.h / 2] : [tr.x + tr.w / 2, tr.y + 4 + 42];
    return { p, start: [at[0] + r.left, at[1] + r.top], cx: table.cx[p], cy: table.cy[p], portrait: view.dr.portrait };
  });
  await page.waitForTimeout(100);
  await drag(page, last.start, await screenOf(page, last.cx, last.cy), last.portrait ? [0, -40] : [-40, 0]);
  const dbg = await page.evaluate(() => { const t = window.__bp.table; return { groups: t.members.size, tray: t.tray.length, placed: t.placed(), n: t.n }; });
  if (dbg.groups !== 1) console.log(name, last, dbg);
  await page.waitForSelector('.ergebnis', { timeout: 3000 });
  const text = await page.textContent('.ergebnis');
  assert.match(text, /Geschafft/);
  assert.match(text, /3 neue Erfolge.*Löse dein erstes Puzzle/);
  const prog = await page.evaluate(() => JSON.parse(localStorage.getItem('truegames.progress')));
  assert.ok(prog.achievements.find((a) => a.id === 'erstes').unlockedAt);
  assert.equal(prog.stats.geloest.value, 1);
  await page.screenshot({ path: `test/e2e/out-${name}.png` }).catch(() => {});
  assert.deepEqual(errors, []);
  await browser.close();
  console.log(`${name}: ok`);
}

let failed = false;
try {
  await run('desktop', { viewport: { width: 1280, height: 800 } });
  await run('phone', { ...devices['Pixel 7'], hasTouch: false });
} catch (e) { console.error(e); failed = true; }
finally { server.kill(); }
process.exit(failed ? 1 : 0);
