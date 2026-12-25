// E2E (spiel.md, 5.2, 5.5, 6.10): Einrasten gleitet und leuchtet, danach rund 2 s nur das Bild, dann eine kleine Karte.
// Aufruf: node test/e2e/abschluss.mjs [Ordner für Bilder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const port = 8105, base = `http://localhost:${port}`, shots = process.argv[2];
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch();
try {
  for (const [width, height, reducedMotion] of [[390, 844, 'no-preference'], [360, 640, 'reduce'], [844, 390, 'no-preference']]) {
    const size = `${width}x${height}`;
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'de-DE', reducedMotion });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`${base}/?test#/neu/motiv/wiesenblumen`);
    await p.locator('[data-n="24"]').tap();
    await p.locator('[data-act=go]').tap();
    await p.waitForFunction(() => window.__bp, null, { timeout: 30000 });
    await p.waitForTimeout(200);

    // Ein Teil mit echtem Touch aus der Ablage ziehen und neben den Platz legen
    const drag = await p.evaluate(() => {
      const { table: T, view } = window.__bp, dr = view.dr, R = dr.trayRect, [a, z] = dr.trayItems();
      // solveAllBut(1) lässt das Teil mit der höchsten Nummer übrig: Dieses darf hier nicht schon liegen
      if (a === T.n - 1) { const i = T.tray.indexOf(a), j = T.tray.indexOf(z); T.tray[i] = z; T.tray[j] = a; }
      const q = dr.trayItems()[0];
      window.log = [];
      const draw = dr.drawTable.bind(dr);
      dr.drawTable = (...a) => { window.log.push({ glide: dr.glide ? dr.glideRest() : 0, seam: !!dr.seam }); draw(...a); };
      const to = dr.toScreen(T.cx[q], T.cy[q]);
      return { q, from: dr.portrait ? [46, R.y + 46] : [R.x + 46, 46], out: dr.portrait ? [46, R.y - 20] : [R.x - 20, 46], to: [to[0] + 6, to[1] + 5] };
    });
    const cdp = await ctx.newCDPSession(p);
    const touch = (type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [{ x: pt[0], y: pt[1] }] : [] });
    await touch('touchStart', drag.from); await touch('touchMove', drag.out); await touch('touchMove', drag.to);
    // Mit dem Teil zielen, nicht mit dem Finger: Es liegt über dem Finger (spiel.md, 6.3)
    const finger = [...drag.to];
    for (let i = 0; i < 12; i++) {
      const [ex, ey] = await p.evaluate(async ({ q, to }) => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const { table: T, view: { dr } } = window.__bp, [x, y] = dr.toScreen(...T.toTable(T.group[q], T.cx[q], T.cy[q]));
        return [to[0] - x, to[1] - y];
      }, drag);
      if (Math.hypot(ex, ey) < 1) break;
      finger[0] += ex; finger[1] += 0.6 * ey; // gedämpft: Am unteren Rand folgt das Teil dem Finger doppelt so schnell
      await touch('touchMove', finger);
    }
    await touch('touchEnd');
    if (shots) { await p.waitForTimeout(130); await p.screenshot({ path: `${shots}/fuge-${size}.png` }); }
    await p.waitForTimeout(600);
    const s = await p.evaluate(() => ({ placed: window.__bp.table.placed(), log: window.log, rest: window.__bp.view.dr.effects() }));
    assert.equal(s.placed, 1, `${size}: eingerastet`);
    assert.ok(s.log.some((x) => x.seam), `${size}: Lichtlinie`);
    assert.equal(s.log.some((x) => x.glide > 0), reducedMotion !== 'reduce', `${size}: Gleiten`);
    assert.ok(!s.rest, `${size}: Effekte enden`);

    // Letztes Teil: Karte kommt erst nach rund 2 s, bis dahin ist die Leiste weg
    await p.evaluate(() => {
      const { table: T, view } = window.__bp;
      T.solveAllBut(1);
      const q = T.tray[0]; T.takeFromTray(q, T.cx[q] + 3, T.cy[q]);
      window.t0 = performance.now();
      new MutationObserver((_, o) => { if (document.querySelector('.ergebnis')) { window.t1 = performance.now(); o.disconnect(); } }).observe(view.root, { childList: true });
      view.afterDrop(q);
    });
    await p.waitForTimeout(900);
    assert.equal(await p.$('.ergebnis'), null, `${size}: Bild steht erst allein`);
    assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.leiste')).opacity), '0');
    // Gezählt und gespeichert ist schon jetzt, auch wenn jemand vorher geht
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('truegames.progress')).stats.geloest.value), 1);
    if (shots) await p.screenshot({ path: `${shots}/feier-${size}.png` });
    await p.waitForSelector('.ergebnis');
    const wait = await p.evaluate(() => window.t1 - window.t0);
    assert.ok(wait > 1900 && wait < 3000, `${size}: Karte nach ${Math.round(wait)} ms`);
    await p.waitForTimeout(600);
    const card = await p.evaluate(() => {
      const { view, net } = window.__bp, r = document.querySelector('.ergebnis .dialog').getBoundingClientRect();
      return { h: r.height, top: r.top, left: r.left, rechts: view.dr.toScreen(net.frame.x + net.frame.w, 0)[0], bild: view.dr.toScreen(0, net.frame.y + net.frame.h)[1] };
    });
    console.log(size, `Karte nach ${Math.round(wait)} ms, ${Math.round(card.h)} px hoch, Bild endet bei ${Math.round(card.bild)}, Karte beginnt bei ${Math.round(card.top)}`);
    if (height < width) assert.ok(card.left >= card.rechts, `${size}: Karte verdeckt das Bild`);
    else assert.ok(card.top >= card.bild, `${size}: Karte verdeckt das Bild`);
    if (shots) await p.screenshot({ path: `${shots}/karte-${size}.png` });
    assert.deepEqual(errors, []);
    await ctx.close();
  }
} finally { await b.close(); server.kill(); }
console.log('abschluss: ok');
