// Schreibt test/golden.json neu. Nur nach einer gewollten Änderung mit neuer gen-Nummer aufrufen.
import { writeFileSync } from 'node:fs';
import { cut, netHash } from '../src/cut/index.js';
import { GOLDEN_CASES } from '../test/golden-cases.js';

const out = {};
for (const g of GOLDEN_CASES) out[g.key] = netHash(cut(g));
writeFileSync(new URL('../test/golden.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(`${GOLDEN_CASES.length} Prüfsummen geschrieben.`);
