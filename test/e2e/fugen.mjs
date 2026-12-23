// E2E (spiel.md, 4.1): Fugen verbundener Teile bleiben auf hellen Bildern hell, auch verkleinert.
// Aufruf: node test/e2e/fugen.mjs [Ordner für Bilder]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const port = 8104, shots = process.argv[2];
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const b = await chromium.launch();
try {
  const p = await b.newPage();
  await p.goto(`http://localhost:${port}/?test`);
  const res = await p.evaluate(async () => {
    const { cut } = await import('/src/cut/index.js');
    const { cutRange } = await import('/src/render/cutter.js');
    const make = (w, h) => new OffscreenCanvas(w, h);
    const net = cut({ w: 1200, h: 900, n: 48, seed: 5 });
    const img = make(1200, 900), g = img.getContext('2d');
    g.fillStyle = '#f4f0e6'; g.fillRect(0, 0, 1200, 900);
    const pieces = cutRange(net, img, 1, make, (c) => c, 0, net.pieces.length);
    const out = {};
    for (const z of [1, 0.6, 0.3]) {
      const c = document.createElement('canvas');
      c.width = 1200 * z; c.height = 900 * z;
      const x = c.getContext('2d');
      x.fillStyle = '#2f3a36'; x.fillRect(0, 0, c.width, c.height); // Filz: der dunkle Tisch darf nicht durchscheinen
      x.scale(z, z);
      for (const P of pieces) x.drawImage(P.bmp, P.bx, P.by, P.bw, P.bh);
      const m = 8, a = x.getImageData(m, m, c.width - 2 * m, c.height - 2 * m).data, l = [];
      for (let i = 0; i < a.length; i += 4) l.push(0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]);
      l.sort((s, t) => s - t);
      out[z] = { min: Math.round(l[0]), dunkel: l.filter((v) => v < 100).length / l.length, bild: c.toDataURL() };
    }
    return out;
  });
  for (const [z, r] of Object.entries(res)) {
    if (shots) writeFileSync(`${shots}/fugen-${z}.png`, Buffer.from(r.bild.split(',')[1], 'base64'));
    console.log(`Zoom ${z}: dunkelster Punkt ${r.min}, Anteil unter 100: ${(r.dunkel * 100).toFixed(2)} %`);
  }
  for (const [z, r] of Object.entries(res)) assert.ok(r.min >= 100, `Zoom ${z}: dunkle Punkte in den Fugen (${r.min})`);
} finally { await b.close(); server.kill(); }
console.log('fugen: ok');
