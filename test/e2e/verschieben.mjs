// E2E (spiel.md, 4.3): Verschieben mit Ebene zeichnet dasselbe Bild wie volles Zeichnen, auch nach Neuaufbau der Ebene.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: '8086' }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch();
for (const dev of ['Pixel 7', 'Desktop Chrome']) {
  const p = await (await b.newContext({ ...devices[dev], locale: 'de-DE' })).newPage();
  await p.goto('http://localhost:8086/?test#/neu/motiv/wiesenblumen');
  await p.click('[data-n="100"]'); await p.click('[data-act=go]');
  await p.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  const r = await p.evaluate(async () => {
    const { table, view } = window.__bp; const dr = view.dr;
    for (const i of [...table.tray]) table.takeFromTray(i, 0, 0);
    table.scatter(table.order.splice(0), Object.assign(() => 0.5, { int: (n) => (n * 0.37) | 0, range: (a, b) => (a + b) / 2 }));
    view.fitAll(); await new Promise((r) => setTimeout(r, 300));
    const px = () => dr.ctx.getImageData(0, 0, dr.canvas.width, dr.canvas.height).data;
    view.mode = 'pan';
    let worst = 0;
    for (const [dx, dy] of [[0, 0], [30, 10], [-120, 80], [400, -300], [900, 900]]) {
      dr.view.x += dx / dr.view.zoom; dr.view.y += dy / dr.view.zoom;
      dr.drawPan(); const a = px(); const P = dr.pan;
      dr.draw(); const b2 = px(); dr.pan = P;
      let diff = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b2[i]) > 8) diff++;
      worst = Math.max(worst, diff / a.length);
    }
    return { worst };
  });
  assert.ok(r.worst < 1e-4, `${dev}: Ebene weicht ab (${r.worst})`);
}
await b.close(); server.kill();
console.log('verschieben: ok');
