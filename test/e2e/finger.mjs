// E2E (spiel.md, 6.3): Das gezogene Teil steigt sanft über den Finger, bleibt überall ablegbar, und die Ansicht
// ändert sich beim Greifen nicht. Aufruf: node test/e2e/finger.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const port = 8093, base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch();
let failed = false;
try {
  for (const [width, height] of [[390, 844], [844, 390]]) {
    const size = `${width}x${height}`, portrait = height > width;
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'de-DE' });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`${base}/?test#/neu/motiv/wiesenblumen`);
    await p.locator('[data-n="100"]').tap();
    await p.locator('[data-act=go]').tap();
    await p.waitForFunction(() => window.__bp, null, { timeout: 30000 });
    await p.waitForTimeout(200);
    const cdp = await ctx.newCDPSession(p);
    const touch = (type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [{ x: pt[0], y: pt[1] }] : [] });
    // Lage von Teil q am Bildschirm: Mitte und Unterkante, dazu die Ansicht
    const at = (q) => p.evaluate(async (q) => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // Berührungen kommen erst mit dem nächsten Bild an
      const { view: { dr }, table: T } = window.__bp, P = dr.pieces[q], g = T.group[q];
      const [x, y] = dr.toScreen(...T.toTable(g, P.bx + P.bw / 2, P.by + P.bh / 2));
      return { x, y, low: y + (P.bh / 2) * dr.view.zoom, view: JSON.stringify(dr.view), tray: T.inTray[q], h: dr.area.h, w: dr.area.w };
    }, q);
    /** Zieht in Schritten von 5 px und gibt die größte Änderung des Abstands Teil–Finger je Schritt zurück. */
    const drag = async (q, from, to) => {
      const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 5);
      let last = null, jump = 0;
      for (let i = 1; i <= n; i++) {
        const f = [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n];
        await touch('touchMove', f);
        const s = await at(q);
        if (last !== null && !s.tray) jump = Math.max(jump, Math.abs(s.y - f[1] - last));
        last = s.tray ? null : s.y - f[1];
      }
      return jump;
    };

    // Aus der Ablage ziehen: am Ende liegt die Unterkante über dem Finger, ohne Sprung
    const [q, start] = await p.evaluate(() => { const { dr } = window.__bp.view; return [dr.trayItems()[1], dr.cellCenter(1)]; });
    const v0 = (await at(q)).view;
    const mid = portrait ? [200, 420] : [350, 200];
    await touch('touchStart', start);
    let jump = await drag(q, start, mid);
    let s = await at(q);
    assert.ok(mid[1] - s.low > 18 && mid[1] - s.low < 26, `${size}: Unterkante ${mid[1] - s.low} px über dem Finger`);
    assert.ok(jump <= 5.5, `${size}: springt um ${jump} px`);
    assert.equal(s.view, v0, `${size}: Zoom und Ausschnitt bleiben`);
    if (process.argv[2]) await p.screenshot({ path: `${process.argv[2]}/finger-${size}.png` });
    // Loslassen lässt das Teil liegen, wo es zu sehen war
    const seen = await at(q);
    await touch('touchEnd');
    let end = await at(q);
    assert.ok(Math.hypot(end.x - seen.x, end.y - seen.y) < 1, `${size}: bleibt beim Ablegen liegen`);

    // Kurze Korrektur: höchstens halb so viel Anhebung wie Weg
    const c = [end.x, end.y];
    await touch('touchStart', c); await drag(q, c, [c[0] + 20, c[1]]);
    const small = await at(q);
    assert.ok(c[1] - small.y <= 10.5, `${size}: kurze Korrektur hebt ${c[1] - small.y} px`);

    // Finger wartet kurz vor dem unteren Rand, das Teil liegt noch über der Randzone: Der Tisch steht still
    const near = [c[0], small.h - 26];
    await drag(q, [c[0] + 20, c[1]], near);
    await p.waitForTimeout(500);
    assert.equal((await at(q)).view, v0, `${size}: Tisch schiebt nicht, solange das Teil nicht am Rand liegt`);

    // Bis zum unteren Rand des Tischs: Teil kommt unter dem Finger an
    const low = [c[0], small.h - 1];
    jump = await drag(q, near, low);
    s = await at(q);
    assert.ok(Math.abs(s.y - low[1]) < 25, `${size}: unterer Rand erreichbar (${Math.round(s.y)} von ${low[1]})`);
    assert.ok(jump <= 5.5, `${size}: springt unten um ${jump} px`);
    // In die Ablage
    const tr = portrait ? [c[0], small.h + 40] : [small.w + 40, 200];
    await drag(q, low, tr);
    await touch('touchEnd');
    assert.equal((await at(q)).tray, 1, `${size}: Ablage nimmt das Teil`);

    // Maus: Teil bleibt unter dem Zeiger
    const m = await p.evaluate(() => window.__bp.view.dr.cellCenter(2)), mq = await p.evaluate(() => window.__bp.view.dr.trayItems()[2]);
    await p.mouse.move(...m); await p.mouse.down(); await p.mouse.move(...mid, { steps: 20 });
    s = await at(mq);
    assert.ok(Math.abs(s.y - mid[1]) < 20, `${size}: Maus ohne Anhebung (${Math.round(s.y - mid[1])})`);
    await p.mouse.up();
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log('finger: ok');
} catch (e) { console.error(e); failed = true; } finally { await b.close(); server.kill(); }
process.exit(failed ? 1 : 0);
