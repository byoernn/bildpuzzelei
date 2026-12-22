// Stellt die Dateien für GitHub Pages in _site zusammen: nur was das Spiel braucht (architektur.md, 7).
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const out = new URL('../_site/', import.meta.url);
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const p of ['index.html', 'src', 'public', 'lab']) cpSync(new URL(`../${p}`, import.meta.url), new URL(p, out), { recursive: true });
writeFileSync(new URL('.nojekyll', out), ''); // Dateien unverändert ausliefern
console.log('_site fertig');
