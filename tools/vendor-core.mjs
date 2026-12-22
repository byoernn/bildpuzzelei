// Übernimmt die Diagnose-Dateien aus truegames-core als Kopie nach src/vendor/truegames-core/ (architektur.md, 8.6).
// Kein npm-Paket und kein Bündeln: Workers Builds braucht so keinen Zugriff auf GitHub.
// Aufruf: node tools/vendor-core.mjs <Pfad zu einem truegames-core-Checkout> <Git-Referenz, z. B. v0.6.0>
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const [repo, ref] = process.argv.slice(2);
if (!repo || !ref) { console.error('Aufruf: node tools/vendor-core.mjs <core-checkout> <ref>'); process.exit(1); }
const FILES = ['client/diag.js', 'shared/diag.js', 'shared/engine.js', 'shared/rng.js', 'shared/names.js'];
const out = new URL('../src/vendor/truegames-core/', import.meta.url);
const commit = execFileSync('git', ['-C', repo, 'rev-parse', `${ref}^{commit}`], { encoding: 'utf8' }).trim();
const version = execFileSync('git', ['-C', repo, 'show', `${commit}:version.txt`], { encoding: 'utf8' }).trim();
for (const f of FILES) {
  const text = execFileSync('git', ['-C', repo, 'show', `${commit}:src/${f}`], { encoding: 'utf8' });
  mkdirSync(new URL(f.replace(/[^/]+$/, ''), out), { recursive: true });
  writeFileSync(new URL(f, out), text);
}
writeFileSync(new URL('HERKUNFT.md', out), `# Kopie aus truegames-core

Nicht von Hand ändern. Neu erzeugen mit \`node tools/vendor-core.mjs <core-checkout> <ref>\`.

- Version: ${version}
- Commit: ${commit}
- Dateien: ${FILES.map((f) => `\`src/${f}\``).join(', ')}
`);
console.log(`truegames-core ${version} (${commit.slice(0, 7)}) übernommen: ${FILES.length} Dateien`);
