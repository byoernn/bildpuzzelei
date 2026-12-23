// E2E (spiel.md, 6.4 und 6.3): Tastatur am Tisch und zweiter Schatten beim Anheben.
// Aufruf: node test/e2e/tastatur.mjs [screenshot-ordner]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const port = 8086, base = `http://localhost:${port}/?test`, shots = process.argv[2];
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

let failed = false;
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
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
  const st = () => page.evaluate(() => {
    const { table: T, view } = window.__bp, g = view.dr.sel;
    return { sel: g, lift: view.dr.lift?.g ?? -1, live: document.querySelector('.live[aria-live]').textContent,
      gx: g >= 0 ? T.gx[g] : 0, gy: g >= 0 ? T.gy[g] : 0, rot: g >= 0 ? T.rot[g] : 0, tray: T.tray.length,
      placed: T.placed(), active: document.activeElement?.className };
  });

  // Mit Tab zum Tisch: Die Leiste kommt vorher, der Tisch ist fokussierbar
  await page.focus('.tisch-canvas');
  assert.equal((await st()).active, 'tisch-canvas');
  assert.ok((await page.getAttribute('.tisch-canvas', 'aria-describedby')) === 'kb-hilfe');

  // Tab wählt, Shift+Tab geht zurück
  await page.keyboard.press('Tab');
  const a = await st();
  assert.ok(a.sel >= 0, 'Tab wählt eine Gruppe');
  assert.match(a.live, /gewählt/);
  await page.keyboard.press('Tab');
  const b = await st();
  assert.notEqual(b.sel, a.sel);
  await page.keyboard.press('Shift+Tab');
  assert.equal((await st()).sel, a.sel);

  // Pfeiltasten heben an und verschieben, Shift fein
  const z = await page.evaluate(() => window.__bp.view.dr.view.zoom);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowLeft');
  const m = await st();
  assert.equal(m.lift, a.sel, 'angehoben');
  assert.ok(Math.abs(m.gx - a.gx - 20 / z) < 1e-6 && Math.abs(m.gy - a.gy - 24 / z) < 1e-6, `verschoben ${m.gx - a.gx}`);
  if (shots) await page.screenshot({ path: `${shots}/tastatur-angehoben.png` });

  // R dreht, Enter legt ab
  await page.keyboard.press('r');
  assert.equal((await st()).rot, (a.rot + 1) % 4);
  await page.keyboard.press('Enter');
  const d = await st();
  assert.equal(d.lift, -1, 'abgelegt');

  // Leertaste holt ein Teil aus der Ablage (alle Teile liegen auf dem Tisch: erst eines zurücklegen)
  await page.evaluate(() => { const { table: T } = window.__bp; const g = T.order.find((h) => !T.locked[h] && T.members.get(h).length === 1); T.putInTray(g); });
  const t0 = (await st()).tray;
  await page.keyboard.press('Space');
  const s = await st();
  assert.equal(s.tray, t0 - 1);
  assert.equal(s.lift, s.sel);
  assert.match(s.live, /Ablage/);
  await page.keyboard.press('Escape');
  assert.equal((await st()).sel, -1);

  // Einrasten mit der Tastatur: Teil neben seinen Platz im Rahmen legen und mit Pfeiltasten hineinschieben
  await page.keyboard.press('Tab');
  const before = (await st()).placed;
  const g = (await st()).sel;
  await page.evaluate((g) => {
    const { table: T, net, view } = window.__bp, p = T.members.get(g)[0];
    T.rot[g] = 0; T.gx[g] = 30 / view.dr.view.zoom; T.gy[g] = 0;   // 30 px rechts vom Platz
  }, g);
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Enter');
  const after = await st();
  assert.ok(after.placed > before, `eingerastet ${before} → ${after.placed}`);
  assert.match(after.live, /verbunden|von/);

  // Tab am Ende verlässt den Tisch (keine Falle)
  for (let i = 0; i < 40 && (await st()).active === 'tisch-canvas'; i++) await page.keyboard.press('Tab');
  assert.notEqual((await st()).active, 'tisch-canvas', 'Tab verlässt den Tisch');

  // Maus beendet die Auswahl
  await page.focus('.tisch-canvas');
  await page.keyboard.press('Tab');
  await page.mouse.click(640, 400);
  assert.equal((await st()).sel, -1);

  // Zweiter Schatten: Die Umgebung der angehobenen Gruppe wird dunkler, mit gleicher Lage und Größe
  const dark = await page.evaluate(() => {
    const { table: T, view } = window.__bp, dr = view.dr;
    const g = T.order.find((h) => !T.locked[h] && T.members.get(h).length === 1);
    const p = T.members.get(g)[0], P = dr.pieces[p];
    const [cx, cy] = T.toTable(g, T.cx[p], T.cy[p]);
    const [sx, sy] = dr.toScreen(cx, cy), r = (Math.max(P.bw, P.bh) * dr.view.zoom) / 2 + 20, k = dr.dpr;
    const sum = (alpha) => {
      dr.shadowAlpha = alpha; dr.lift = { g, cx, cy }; dr.draw();
      const d = dr.ctx.getImageData(Math.round((sx - r) * k), Math.round((sy - r) * k), Math.round(2 * r * k), Math.round(2 * r * k)).data;
      let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
      return s / (d.length / 4);
    };
    const off = sum(0), on = sum(0.32);
    dr.lift = null; dr.draw();
    return { off, on };
  });
  assert.ok(dark.on < dark.off - 3, `Schatten sichtbar: ${JSON.stringify(dark)}`);
  assert.deepEqual(errors, []);
  console.log('tastatur: ok');
} catch (e) { console.error(e); failed = true; }
finally { await browser.close(); server.kill(); }
process.exit(failed ? 1 : 0);
