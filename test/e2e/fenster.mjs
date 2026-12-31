// E2E (architektur.md, 8.5): Zwei Fenster mit demselben Puzzle, und der letzte Zug übersteht schnelles Schließen.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const port = 8108, base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch();
// Playwright hält jedes Fenster für vorn. Darum stellen wir Vorder- und Hintergrund selbst.
const front = async (p, on) => { await p.evaluate((v) => { Object.defineProperty(document, 'hidden', { value: !v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); if (v) dispatchEvent(new Event('focus')); }, on); await p.waitForTimeout(300); };
const loaded = (p) => p.waitForFunction(() => window.__bp, null, { timeout: 30000 });
/** Legt k Teile der Ablage richtig auf den Tisch, wie ein Zug: danach meldet der Tisch onSave. */
const lay = (p, k, saveNow = true) => p.evaluate(async ([n, now]) => { const { table: T, save, view } = window.__bp; for (let i = 0; i < n; i++) { const q = T.tray[0]; T.takeFromTray(q, 100 + 40 * i, 100); } view.dirty = true; if (now) await save(); else view.o.onSave(); return T.tray.length; }, [k, saveNow]);
const tray = (p) => p.evaluate(() => window.__bp.table.tray.length);
const stored = (p, id) => p.evaluate((x) => new Promise((r) => { const q = indexedDB.open('bildpuzzelei'); q.onsuccess = () => { const g = q.result.transaction('puzzle').objectStore('puzzle').get(x); g.onsuccess = () => { q.result.close(); r(JSON.stringify(g.result?.stand ?? null)); }; }; }), id);
const NOTE = /anderes Fenster hat weitergepuzzelt|Another window has played on/;
const note = (p) => p.locator('.toast').first().innerText({ timeout: 8000 }).catch(() => '');
const errors = [];
async function pair({ viewport = { width: 390, height: 844 }, locale = 'de-DE' } = {}) {
  const ctx = await b.newContext({ viewport, hasTouch: true, isMobile: true, locale });
  const open = async (hash) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(`${base}/?test#${hash}`); return p; };
  const a = await open('/neu/motiv/wiesenblumen');
  await a.locator('[data-n="24"], [data-n]').first().tap();
  await a.locator('[data-act=go]').tap();
  await loaded(a); await a.evaluate(() => window.__bp.save());
  const id = await a.evaluate(() => location.hash.split('/').pop());
  const second = async () => { const p = await open(`/puzzle/${id}`); await loaded(p); return p; };
  return { ctx, a, id, second };
}
const cases = {
  async 'Zurückkehren übernimmt den neueren Stand und sagt es'() {
    const w = await pair(); await front(w.a, false);
    const p = await w.second(); const n = await lay(p, 5); await front(p, false); const s = await stored(p, w.id);
    await front(w.a, true); assert.match(await note(w.a), NOTE); await loaded(w.a);
    assert.equal(await tray(w.a), n); assert.equal(await stored(w.a, w.id), s);
    assert.equal(await lay(w.a, 1), n - 1); assert.notEqual(await stored(w.a, w.id), s); // hier geht es weiter
    await front(p, true); assert.match(await note(p), NOTE); await loaded(p); assert.equal(await tray(p), n - 1); // und zurück
    await w.ctx.close();
  },
  async 'Zug, Verstecken und Verlassen auf dem alten Tisch überschreiben nichts'() {
    for (const act of [(a) => lay(a, 1, false), (a) => front(a, false), (a) => a.evaluate(() => { location.hash = '#/'; })]) {
      const w = await pair(), p = await w.second(); await lay(p, 5); const s = await stored(p, w.id);
      await act(w.a); await w.a.waitForTimeout(1200); assert.equal(await stored(p, w.id), s); await w.ctx.close();
    }
  },
  async 'Zwei verschiedene Puzzle stören sich nicht'() {
    const w = await pair(), id2 = await w.a.evaluate(async () => { const m = await import('/src/store/db.js'); const r = { ...window.__bp.rec, id: m.newId(), stand: null }; await m.db.put('puzzle', r); return r.id; });
    const p = await w.ctx.newPage(); await p.goto(`${base}/?test#/puzzle/${id2}`); await loaded(p); await lay(p, 3);
    await front(w.a, false); await front(w.a, true); assert.equal(await w.a.locator('.toast').count(), 0); const n = await lay(w.a, 2); await w.a.reload(); await loaded(w.a); assert.equal(await tray(w.a), n); await w.ctx.close();
  },
  async 'Der letzte Zug übersteht schnelles Schließen'() {
    for (let i = 0; i < 4; i++) {
      const w = await pair(), n = await lay(w.a, 2 + i, false);
      const gone = w.a.waitForEvent('close'); await w.a.close({ runBeforeUnload: true }); await gone;
      const p = await w.second(); assert.equal(await tray(p), n, `Lauf ${i + 1}`); await w.ctx.close();
    }
  },
  async 'Meldung passt in kleine Fenster'() {
    for (const [width, height, locale] of [[320, 568, 'de-DE'], [640, 360, 'en-GB'], [390, 844, 'en-GB']]) {
      const w = await pair({ viewport: { width, height }, locale }); await front(w.a, false); const p = await w.second(); await lay(p, 3); await front(w.a, true);
      assert.match(await note(w.a), NOTE); const r = await w.a.locator('.toast').first().boundingBox();
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= width && r.y + r.height <= height, JSON.stringify(r));
      if (process.env.SHOTS) { await loaded(w.a); await w.a.screenshot({ path: `${process.env.SHOTS}/bp-fenster-${width}.png` }); }
      await w.ctx.close();
    }
  },
};
let failed = false;
try {
  await Promise.all(Object.entries(cases).map(async ([name, run]) => { try { await run(); console.log('ok', name); } catch (e) { failed = true; console.log('FEHLER', name, e.message.split('\n').slice(0, 4).join(' ')); } }));
  if (errors.length) { failed = true; console.log('FEHLER Skriptfehler', errors); }
} finally { await b.close(); server.kill(); }
if (failed) process.exit(1);
console.log('fenster: ok');
