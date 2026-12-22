// Prüft, dass Chromium (und WebKit, falls vorhanden) dieselben Prüfsummen wie Node liefern (spiel.md, 10).
// Aufruf: node tools/check-browsers.mjs  (startet den Labor-Server selbst)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import golden from '../test/golden.json' with { type: 'json' };

const require = createRequire(import.meta.url);
const pw = require('playwright');
const port = 8099;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
let bad = 0;
try {
  for (const name of ['chromium', 'webkit', 'firefox']) {
    let browser;
    try { browser = await pw[name].launch(); } catch { console.log(`${name}: nicht installiert, übersprungen`); continue; }
    const page = await browser.newPage();
    await page.goto(`http://localhost:${port}/lab/`);
    const got = await page.evaluate(async () => {
      const { cut, netHash } = await import('/src/cut/index.js');
      const { GOLDEN_CASES } = await import('/test/golden-cases.js');
      return Object.fromEntries(GOLDEN_CASES.map((g) => [g.key, netHash(cut(g))]));
    });
    const diff = Object.keys(golden).filter((k) => got[k] !== golden[k]);
    console.log(`${name}: ${diff.length === 0 ? 'alle 20 gleich' : `${diff.length} abweichend`}`);
    bad += diff.length;
    await browser.close();
  }
} finally { server.kill(); }
process.exit(bad ? 1 : 0);
