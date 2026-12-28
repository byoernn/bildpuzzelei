// E2E (spiel.md, 6.2): Ablage mit Schwung, mehreren Reihen, Farbsortierung und Schalen; Zeichenzeit mit 999 Teilen.
// Aufruf: node test/e2e/ablage.mjs [Ordner für Bilder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const port = 8106, base = `http://localhost:${port}`, shots = process.argv[2];
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch();
try {
  for (const [width, height, n] of [[390, 844, 1000], [360, 640, 100], [844, 390, 100]]) {
    const size = `${width}x${height}`, portrait = height > width;
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'de-DE' });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`${base}/?test#/neu/motiv/wiesenblumen`);
    await p.locator(`[data-n="${n}"]`).tap();
    await p.locator('[data-act=go]').tap();
    await p.waitForFunction(() => window.__bp, null, { timeout: 30000 });
    await p.waitForTimeout(200);
    const cdp = await ctx.newCDPSession(p);
    const touch = (type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [{ x: pt[0], y: pt[1] }] : [] });
    const st = () => p.evaluate(() => { const { view: { dr }, table: T } = window.__bp; return { scroll: dr.trayScroll, rows: dr.trayRows, items: dr.trayItems().length, bowl: dr.bowl, R: dr.trayRect, tray: T.tray.length, open: dr.trayOpen }; });

    // Schwung: Ein schneller Wischer rollt nach dem Loslassen weiter, ein Tippen hält an
    const swipe = async () => {
      const { R } = await st();
      const at = (d) => (portrait ? [width - 40 - d, R.y + R.h - 40] : [R.x + 40, height - 30 - d]);
      await touch('touchStart', at(0));
      for (let i = 1; i <= 8; i++) { await touch('touchMove', at(i * 25)); await p.waitForTimeout(8); }
      await touch('touchEnd');
    };
    await swipe();
    const s0 = (await st()).scroll;
    await p.waitForTimeout(250);
    const s1 = (await st()).scroll;
    assert.ok(s1 > s0 + 40, `${size}: rollt nach (${Math.round(s0)} → ${Math.round(s1)})`);
    await p.waitForTimeout(2200);
    const s2 = (await st()).scroll;
    await p.waitForTimeout(100);
    assert.equal((await st()).scroll, s2, `${size}: kommt zur Ruhe`);

    // Aufziehen am Griff
    const g = await p.locator('.griff').boundingBox();
    const gp = [g.x + g.width / 2, g.y + g.height / 2];
    await touch('touchStart', gp); await touch('touchMove', portrait ? [gp[0], gp[1] - 40] : [gp[0] - 40, gp[1]]); await touch('touchEnd');
    await p.waitForTimeout(150);
    let s = await st();
    assert.ok(s.open && s.rows >= 2, `${size}: offen mit ${s.rows} Reihen`);
    // Antippen schließt und öffnet
    await p.locator('.griff').tap(); await p.waitForTimeout(150); assert.equal((await st()).open, false, `${size}: Griff tippen`);
    await p.locator('.griff').tap(); await p.waitForTimeout(150); assert.equal((await st()).open, true, `${size}: Griff tippen`);
    // Ein Tipp auf einen Knopf kommt auch direkt nach schnellem Ziehen am Griff an (src/ui/touch.js)
    await p.evaluate(() => { window.__hint = 0; document.querySelector('[data-act=hint]').addEventListener('click', () => { window.__hint++; }); });
    const h = await p.locator('[data-act=hint]').boundingBox(), hp = [h.x + h.width / 2, h.y + h.height / 2];
    for (let i = 0; i < 4; i++) {
      const q = await p.locator('.griff').boundingBox(), from = [q.x + q.width / 2, q.y + q.height / 2], d = i % 2 ? -14 : 14;
      await touch('touchStart', from);
      for (let j = 1; j <= 5; j++) await touch('touchMove', portrait ? [from[0], from[1] + d * j] : [from[0] + d * j, from[1]]);
      await touch('touchEnd'); await p.touchscreen.tap(...hp); await p.waitForTimeout(600);
      assert.equal((await st()).open, i % 2 === 1, `${size}: Griff folgt dem Ziehen ${i + 1}`);
    }
    assert.equal(await p.evaluate(() => window.__hint), 4, `${size}: Tipp-Knopf direkt nach dem Ziehen am Griff`);
    // Alle Knöpfe liegen in der Ablage und überdecken sich nicht
    const boxes = await p.$$eval('.ablage-leiste button', (l) => l.map((x) => { const r = x.getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom, r.height]; }));
    boxes.forEach((r, i) => { assert.ok(r[0] >= s.R.x && r[1] <= width && r[4] >= 44, `${size}: Knopf ${i} ${r}`); if (i) assert.ok(r[0] >= boxes[i - 1][1], `${size}: Knöpfe ${i} überlappt`); });

    const frei = await p.evaluate(() => {
      const { view: { dr }, net: { frame: F } } = window.__bp, [x0, y0] = dr.toScreen(F.x, F.y), [x1, y1] = dr.toScreen(F.x + F.w, F.y + F.h);
      return x0 >= 0 && y0 >= dr.topInset && x1 <= dr.area.w && y1 <= dr.area.h;
    });
    assert.ok(frei, `${size}: offene Ablage lässt den Rahmen ganz sichtbar`);
    // Tastatur: Enter auf dem Griff
    await p.waitForTimeout(700);
    await p.focus('.griff'); await p.keyboard.press('Enter'); assert.equal((await st()).open, false, 'Enter schließt');
    await p.keyboard.press('Enter'); assert.equal((await st()).open, true, 'Enter öffnet');

    // Nach Farbe sortieren
    await p.locator('[data-act=color]').tap();
    await p.waitForTimeout(100);
    const jump = await p.evaluate(() => {
      const { view, table: T } = window.__bp, c = view.rgb, d = (a, b) => Math.hypot(c[3 * a] - c[3 * b], c[3 * a + 1] - c[3 * b + 1], c[3 * a + 2] - c[3 * b + 2]);
      const mean = (l) => l.slice(1).reduce((x, q, i) => x + d(l[i], q), 0) / (l.length - 1);
      return { sorted: mean(T.tray), plain: mean([...T.tray].sort((a, b) => (a * 7919) % 1009 - (b * 7919) % 1009)) };
    });
    assert.ok(jump.sorted < jump.plain * 0.6, `${size}: Nachbarn ähnlicher (${jump.sorted.toFixed(0)} statt ${jump.plain.toFixed(0)})`);
    if (shots) await p.screenshot({ path: `${shots}/ablage-${size}.png` });

    // Teil aus der Ablage auf Schale 2 ziehen
    const q = await p.evaluate(() => { const { dr } = window.__bp.view; return { p: dr.trayItems()[1], at: dr.cellCenter(1) }; });
    const bowl = await p.locator('[data-bowl="2"]').boundingBox(), to = [bowl.x + bowl.width / 2, bowl.y + bowl.height / 2];
    await touch('touchStart', q.at);
    for (const d of [6, 14, 24]) await touch('touchMove', portrait ? [q.at[0], q.at[1] - d] : [q.at[0] - d, q.at[1]]);
    await touch('touchMove', to);
    await p.waitForTimeout(80);
    assert.ok(await p.evaluate(() => document.querySelector('[data-bowl="2"]').classList.contains('ziel')), `${size}: Schale hervorgehoben`);
    await touch('touchEnd');
    await p.waitForTimeout(50);
    assert.equal(await p.evaluate((x) => window.__bp.table.bowl[x], q.p), 2, `${size}: Teil liegt in Schale 2`);
    assert.equal((await st()).tray, s.tray, 'kein Teil verloren');
    await p.locator('[data-bowl="2"]').tap(); await p.waitForTimeout(100);
    assert.equal((await st()).items, 1);

    // Tipp auf ein Teil einer anderen Schale zeigt diese Schale
    await p.evaluate(() => window.__bp.view.showHint());
    s = await st();
    const inBowl = await p.evaluate(() => { const { view, table: T } = window.__bp; const h = view.dr.hint.p; return T.inTray[h] ? T.bowl[h] : -1; });
    assert.equal(s.bowl, inBowl, `${size}: Tipp wechselt zur Schale des Teils`);

    // Neu laden: Schale und offene Ablage bleiben
    await p.waitForTimeout(700);
    await p.reload();
    await p.waitForFunction(() => window.__bp, null, { timeout: 30000 });
    assert.equal(await p.evaluate((x) => window.__bp.table.bowl[x], q.p), 2, 'Schale nach Neuladen');
    assert.equal((await st()).open, true);

    if (n === 1000) {
      const ms = await p.evaluate(async () => {
        const { view } = window.__bp, dr = view.dr, l = [];
        dr.bowl = 0; dr.draw(); dr.drawPan();
        for (let i = 0; i < 60; i++) { dr.trayScroll += 40; dr.clampTrayScroll(); const t = performance.now(); dr.drawPan(); l.push(performance.now() - t); await new Promise(requestAnimationFrame); }
        l.sort((a, b) => a - b);
        return { mitte: l[30], p95: l[57] };
      });
      console.log(`999 Teile, ${s.rows} Reihen, Rollen: ${ms.mitte.toFixed(1)} ms je Bild, 95 %: ${ms.p95.toFixed(1)} ms`);
      assert.ok(ms.p95 < 16, `Rollen zu langsam: ${ms.p95}`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
} finally { await b.close(); server.kill(); }
console.log('ablage: ok');
