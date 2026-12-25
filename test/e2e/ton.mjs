// E2E (spiel.md, 6.3 und 6.7): Drehanimation beim Tippen, Töne beim Drehen, Einrasten und Fertig,
// Ton abschaltbar unter Info, ohne Animation bei reduzierter Bewegung. Aufruf: node test/e2e/ton.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8089, base = `http://localhost:${port}/?test`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

async function newPuzzle(page) {
  await page.goto(`${base}#/neu/motiv/wiesenblumen`);
  await page.waitForSelector('[data-n="24"]');
  await page.click('[data-n="24"]');
  if (!(await page.isChecked('[data-x=drehen]'))) await page.check('[data-x=drehen]');
  await page.click('[data-act=go]');
  await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  // Teile verstreut auf den Tisch legen: Ein neues Puzzle beginnt mit allen Teilen in der Ablage (spiel.md, 6.2)
  await page.evaluate(async () => {
    const { table: T, view, net } = window.__bp, perm = T.tray.splice(0);
    for (const p of perm) T.inTray[p] = 0;
    T.scatter(perm, (await import('/src/cut/rng.js')).stream(net.seed, 'lage'));
    view.fitAll();
  });
  await page.waitForTimeout(300);
}

/** Bildschirmpunkt der Mitte von Teil p. */
const screenOf = (page, p) => page.evaluate((p) => {
  const { table: t, view } = window.__bp, r = view.canvas.getBoundingClientRect();
  const [x, y] = view.dr.toScreen(...t.toTable(t.group[p], t.cx[p], t.cy[p]));
  return [x + r.left, y + r.top];
}, p);

let failed = false;
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await newPuzzle(page);

  // 1. Tippen dreht mit Animation und Ton
  const p = await page.evaluate(() => { const { table: t } = window.__bp; return t.order.map((g) => t.members.get(g)[0]).find((q) => !t.inTray[q]); });
  const [x, y] = await screenOf(page, p);
  const rot0 = await page.evaluate((p) => window.__bp.table.rot[window.__bp.table.group[p]], p);
  // Im Bild mitschreiben, was gezeichnet wird: Eine Abfrage von außen kommt auf langsamen Rechnern nach den 120 ms an
  await page.evaluate(() => {
    const { dr } = window.__bp.view, orig = dr.spinOffset;
    window.__spin = [];
    dr.spinOffset = function (g) { const o = orig.call(this, g); if (o) window.__spin.push(o); return o; };
  });
  await page.touchscreen.tap(x, y);
  const rot1 = await page.evaluate((p) => { const { table: t } = window.__bp; return t.rot[t.group[p]]; }, p);
  assert.equal(rot1, (rot0 + 1) % 4, 'Teil ist gedreht');
  await page.waitForTimeout(300);
  const offs = await page.evaluate(() => { delete window.__bp.view.dr.spinOffset; return window.__spin; });
  if (process.env.ZEIGEN) console.log('Drehwinkel', offs.map((o) => Math.round(o)).join(' '));
  assert.ok(offs.some((o) => o < 0 && o > -90), `Animation läuft: ${offs}`);
  await page.waitForTimeout(200);
  const after = await page.evaluate((p) => { const { view, table: t } = window.__bp; return { off: view.dr.spinOffset(t.group[p]), n: view.dr.spin.size, played: { ...window.__bp.sound.played } }; }, p);
  assert.equal(after.off, 0); assert.equal(after.n, 0);
  assert.equal(after.played.turn, 1, JSON.stringify(after.played));

  // 2. Einrasten und Fertig klingen
  await page.evaluate(() => {
    const { table: t, view } = window.__bp;
    t.solveAllBut(3);
    const a = t.order.filter((g) => !t.locked[g] && t.members.get(g).length === 1).map((g) => t.members.get(g)[0])[0];
    const g = t.group[a]; t.rot[g] = 0; t.gx[g] = 0; t.gy[g] = 0;
    view.afterDrop(g);
  });
  await page.waitForTimeout(200); // Der Ton kommt im Kontaktmoment, nach dem Gleiten
  assert.ok((await page.evaluate(() => window.__bp.sound.played.frame)) >= 1, 'Ton beim Einrasten im Rahmen');
  await page.evaluate(() => { const { table: t, view } = window.__bp; t.solveAllBut(0); view.finish(); });
  await page.waitForSelector('.ergebnis', { timeout: 5000 });
  const played = await page.evaluate(() => ({ ...window.__bp.sound.played }));
  assert.ok(played.frame >= 1, JSON.stringify(played));
  assert.equal(played.done, 1);

  // 3. Ton aus unter Info: kein Ton mehr
  await page.goto(`${base}#/info`);
  await page.waitForSelector('[data-set=ton]');
  await page.uncheck('[data-set=ton]');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('bp.v1.settings')).ton), false);
  await newPuzzle(page);
  const q = await page.evaluate(() => { const { table: t } = window.__bp; return t.order.map((g) => t.members.get(g)[0]).find((q) => !t.inTray[q]); });
  await page.touchscreen.tap(...(await screenOf(page, q)));
  await page.waitForTimeout(200);
  assert.deepEqual(await page.evaluate(() => ({ ...window.__bp.sound.played })), played, 'kein neuer Ton');
  // Pegel: hörbar, aber leise und ohne Übersteuern
  for (const n of ['lift', 'turn', 'snap', 'frame', 'done']) {
    const pk = await page.evaluate(async (n) => {
      const { data } = await (await import('/src/ui/sound.js')).renderSound(n, 1);
      let m = 0; for (const v of data) m = Math.max(m, Math.abs(v)); return m;
    }, n);
    assert.ok(pk > 0.05 && pk < 0.5, `${n}: Spitze ${pk}`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();

  // 4. Reduzierte Bewegung: drehen ohne Animation
  const ctx2 = await browser.newContext({ ...devices['Pixel 7'], locale: 'de-DE', reducedMotion: 'reduce' });
  const page2 = await ctx2.newPage();
  await newPuzzle(page2);
  const r = await page2.evaluate(() => { const { table: t } = window.__bp; return t.order.map((g) => t.members.get(g)[0]).find((q) => !t.inTray[q]); });
  await page2.touchscreen.tap(...(await screenOf(page2, r)));
  assert.equal(await page2.evaluate(() => window.__bp.view.dr.spin.size), 0);
  await ctx2.close();
  console.log('ton: ok');
} catch (e) { console.error(e); failed = true; }
finally { await browser.close(); server.kill(); }
process.exit(failed ? 1 : 0);
