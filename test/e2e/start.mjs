// E2E (spiel.md, 6.1, 6.2, 7.2): „Los“ sofort sichtbar, Teile beim Start groß genug, sofort speichern bei `hidden`.
// Aufruf: node test/e2e/start.mjs [Ordner für Bilder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const port = 8103, base = `http://localhost:${port}`, shots = process.argv[2];
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch();
const fails = [];
const check = (ok, text) => { if (!ok) fails.push(text); };
try {
  for (const [width, height] of [[390, 844], [360, 640], [844, 390]]) {
    const size = `${width}x${height}`;
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'de-DE' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => fails.push(`${size}: ${e.message}`));
    for (const n of [12, 24, 49]) {
      await p.goto(`${base}/?test&x=${n}#/neu/motiv/wiesenblumen`);
      await p.waitForSelector('[data-act=go]');
      await p.waitForTimeout(200);
      const los = await p.evaluate(() => {
        const r = document.querySelector('[data-act=go]').getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { bottom: r.bottom, free: !!top?.closest('[data-act=go]') };
      });
      check(los.bottom <= height && los.free, `${size}: „Los“ nicht sichtbar (unten bei ${Math.round(los.bottom)})`);
      if (shots && n === 24) await p.screenshot({ path: `${shots}/neu-${size}.png` });
      // Die letzte Einstellung darf nicht unter den Knöpfen liegen
      const over = await p.evaluate(() => {
        scrollTo(0, 1e6);
        return document.querySelector('.einstellungen fieldset:last-of-type').getBoundingClientRect().bottom - document.querySelector('.aktionen').getBoundingClientRect().top;
      });
      check(over <= 0, `${size}: Zusätze liegen unter „Los“ (${Math.round(over)} px)`);
      await p.evaluate(() => scrollTo(0, 0));
      await p.locator(`[data-n="${n}"]`).tap();
      await p.locator('[data-act=go]').tap();
      await p.waitForFunction(() => window.__bp, null, { timeout: 30000 });
      await p.waitForTimeout(200);
      const m = await p.evaluate(() => {
        const { table, view, net } = window.__bp, dr = view.dr, z = dr.view.zoom;
        return { d: table.d * z, w: (net.frame.w * z) / dr.area.w, h: (net.frame.h * z) / (dr.area.h - dr.topInset), tray: table.tray.length };
      });
      console.log(size, n, `Teil ${m.d.toFixed(1)} px, Rahmen ${(m.w * 100).toFixed(0)} % breit, ${(m.h * 100).toFixed(0)} % hoch`);
      if (n <= 24) check(m.d >= 44, `${size}, ${n} Teile: Teil nur ${m.d.toFixed(1)} px`);
      check(Math.max(m.w, m.h) >= 0.94, `${size}, ${n} Teile: Rahmen füllt die Fläche nicht`);
      if (shots && n === 24) await p.screenshot({ path: `${shots}/tisch-${size}.png` });
    }

    // Sofort speichern: nach dem Ablegen die Seite verstecken, 100 ms später muss der Stand in IndexedDB liegen
    const saved = await p.evaluate(async () => {
      const { table, view, rec } = window.__bp;
      const q = table.tray[0] ?? 0;
      if (!table.takeFromTray(q, table.cx[q], table.cy[q])) table.placePieceCenter(q, table.cx[q], table.cy[q]);
      view.afterDrop(q);
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((r) => setTimeout(r, 100));
      const { db } = await import('/src/store/db.js');
      return (await db.get('puzzle', rec.id)).placed;
    });
    check(saved === 1, `${size}: Stand bei hidden nicht sofort gespeichert (placed ${saved})`);

    // Abbruch nach erfolgreicher Anfrage (etwa Speicher voll beim Abschluss) meldet nur `abort`: put muss scheitern, statt ewig zu warten
    const aborted = await p.evaluate(async () => {
      const { db } = await import('/src/store/db.js');
      const put = IDBObjectStore.prototype.put, commit = IDBTransaction.prototype.commit;
      IDBTransaction.prototype.commit = () => {}; // nach commit() lässt sich nicht mehr abbrechen, das kann nur noch der Browser
      IDBObjectStore.prototype.put = function (...a) { const r = put.apply(this, a); r.addEventListener('success', () => this.transaction.abort()); return r; };
      try {
        return await Promise.race([db.put('puzzle', { id: 'abbruch' }).then(() => 'ok', () => 'fehler'), new Promise((r) => setTimeout(() => r('hängt'), 1000))]);
      } finally { IDBObjectStore.prototype.put = put; IDBTransaction.prototype.commit = commit; }
    });
    check(aborted === 'fehler', `${size}: abgebrochene Transaktion: ${aborted}`);
    await ctx.close();
  }
} finally { await b.close(); server.kill(); }
assert.deepEqual(fails, []);
console.log('start: ok');
