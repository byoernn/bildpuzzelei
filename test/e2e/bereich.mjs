// E2E (spiel.md, 6.5b): Schloss sperrt das Verschieben mit einem Finger; Bereich im Raster wählen.
// Aufruf: node test/e2e/bereich.mjs [screenshot-ordner]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8084, base = `http://localhost:${port}/?test`, shots = process.argv[2];
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

async function swipe(page, x, y, dx, dy) {
  const c = await page.context().newCDPSession(page);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }] });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await c.detach();
  await page.waitForTimeout(400); // sonst wertet Chrome den nächsten Tipp als Teil derselben Geste
}
/** Bildschirmpunkt ohne Teil, Leiste und Ablage. */
const emptySpot = (page) => page.evaluate(() => {
  const { view } = window.__bp, dr = view.dr, r = view.canvas.getBoundingClientRect();
  for (let y = 120; y < dr.area.h - 40; y += 17) for (let x = 30; x < dr.area.w - 30; x += 17)
    if (!dr.hit(x, y) && !dr.inTray(x, y)) return [x + r.left, y + r.top];
  return null;
});
const viewOf = (page) => page.evaluate(() => ({ ...window.__bp.view.dr.view }));

let failed = false;
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/neu/motiv/wiesenblumen`);
  await page.waitForSelector('[data-n="300"]');
  await page.click('[data-n="300"]');
  await page.click('[data-act=go]');
  await page.waitForFunction(() => window.__bp, null, { timeout: 60000 });
  await page.waitForTimeout(400);

  // 0. Trefferzone: 16 px neben einem Teil trifft der Finger (20 px), die Maus nicht (12 px)
  const zone = await page.evaluate(() => {
    const { table: T, view } = window.__bp, dr = view.dr;
    const p = T.tray[0], [cx, cy] = dr.toTable(dr.area.w / 2, dr.area.h / 2);
    T.takeFromTray(p, cx, cy);
    let [sx, sy] = dr.toScreen(cx, cy);
    while (dr.hit(sx + 1, sy, 0)) sx += 1;          // rechter Rand des Teils auf dieser Höhe
    const out = { finger: dr.hit(sx + 16, sy, 20)?.p, maus: dr.hit(sx + 16, sy, 12)?.p ?? -1, p };
    T.putInTray(T.group[p]); view.dirty = true;
    return out;
  });
  assert.equal(zone.finger, zone.p, 'Finger trifft 16 px daneben');
  assert.equal(zone.maus, -1, 'Maus trifft 16 px daneben nicht');

  // 1. Ohne Sperre verschiebt ein Finger auf leerem Tisch die Ansicht
  let [x, y] = await emptySpot(page);
  let v0 = await viewOf(page);
  await swipe(page, x, y, 60, 40);
  assert.notDeepEqual(await viewOf(page), v0, 'ohne Sperre verschiebt ein Finger');

  // 2. Schloss: ein Finger verschiebt nichts mehr, Einstellung bleibt gespeichert
  await page.tap('[data-act=lock]');
  assert.equal(await page.getAttribute('[data-act=lock]', 'aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('bp.v1.settings')).lock), true);
  [x, y] = await emptySpot(page);
  v0 = await viewOf(page);
  await swipe(page, x, y, 60, 40);
  assert.deepEqual(await viewOf(page), v0, 'gesperrt: Ansicht bleibt');
  // Ein loses Teil lässt sich weiter ziehen
  const moved = await page.evaluate(() => {
    const { table: T, view } = window.__bp, dr = view.dr, r = view.canvas.getBoundingClientRect();
    const p = T.tray[0], [cx, cy] = dr.toTable(dr.area.w / 2, dr.area.h / 2);
    T.takeFromTray(p, cx, cy); view.dirty = true;
    const g = T.group[p], [sx, sy] = dr.toScreen(...T.toTable(g, T.cx[p], T.cy[p]));
    return { p, x: sx + r.left, y: sy + r.top, gx: T.gx[g] };
  });
  await page.waitForTimeout(100);
  await swipe(page, moved.x, moved.y, 40, 0);
  assert.notEqual(await page.evaluate((p) => window.__bp.table.gx[window.__bp.table.group[p]], moved.p), moved.gx, 'Teil ziehen geht');
  await page.tap('[data-act=lock]');
  assert.equal(await page.getAttribute('[data-act=lock]', 'aria-pressed'), 'false');

  // 3. Bereich: Vorschau öffnen, Raster mit 9 Feldern (300 Teile), Feld 5 wählen
  await page.tap('[data-act=preview]');
  await page.waitForSelector('.gross:not([hidden]) .raster button');
  assert.equal(await page.locator('.raster button').count(), 9);
  if (shots) await page.screenshot({ path: `${shots}/bereich-raster.png` });
  await page.tap('.raster button[data-k="4"]');
  await page.waitForTimeout(500);
  const f = await page.evaluate(() => {
    const { view, table: T } = window.__bp, dr = view.dr;
    return { k: dr.fokus?.k, items: dr.trayItems().length, ok: dr.trayItems().every((p) => dr.fokus.mask[p]),
      inRegion: dr.fokus.mask.reduce((a, b) => a + b, 0), tray: T.tray.length, hidden: document.querySelector('.gross').hidden,
      chip: document.querySelector('[data-act=fokus-aus]').textContent, live: document.querySelector('.live[aria-live]').textContent };
  });
  assert.equal(f.k, 4); assert.ok(f.hidden, 'Vorschau zu');
  assert.ok(f.ok && f.items > 0 && f.items < f.tray, `Ablage gefiltert: ${f.items} von ${f.tray}`);
  assert.match(f.chip, /Bereich 5\/9/);
  assert.match(f.live, /Bereich 5 von 9/);
  if (shots) await page.screenshot({ path: `${shots}/bereich-tisch.png` });

  // Im Bereich verschiebt ein Finger die Ansicht nicht
  [x, y] = await emptySpot(page);
  v0 = await viewOf(page);
  await swipe(page, x, y, 60, 40);
  assert.deepEqual(await viewOf(page), v0, 'Bereich: Ansicht bleibt');

  // Tipp zeigt ein Teil aus dem Bereich
  await page.tap('[data-act=hint]');
  assert.ok(await page.evaluate(() => { const dr = window.__bp.view.dr; return dr.fokus.mask[dr.hint.p] === 1; }), 'Tipp im Bereich');

  // Aufräumen: Ablage zeigt weiter nur Teile des Bereichs
  await page.tap('[data-act=tidy]');
  assert.ok(await page.evaluate(() => { const dr = window.__bp.view.dr; return dr.trayItems().every((p) => dr.fokus.mask[p]); }));

  // Bereich bleibt nach Neuladen erhalten
  await page.evaluate(() => window.__bp.save());
  await page.waitForTimeout(300);
  await page.reload();
  await page.waitForFunction(() => window.__bp?.view?.dr?.fokus, null, { timeout: 60000 });
  assert.equal(await page.evaluate(() => window.__bp.view.dr.fokus.k), 4);

  // ✕ in der Leiste zeigt wieder das ganze Bild
  await page.tap('[data-act=fokus-aus]');
  assert.equal(await page.evaluate(() => window.__bp.view.dr.fokus), null);
  assert.ok(await page.isHidden('[data-act=fokus-aus]'));
  assert.deepEqual(errors, []);
  console.log('bereich: ok');
} catch (e) { console.error(e); failed = true; }
finally { await browser.close(); server.kill(); }
process.exit(failed ? 1 : 0);
