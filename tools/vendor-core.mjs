// Übernimmt die Diagnose-Dateien aus truegames-core als Kopie nach src/vendor/truegames-core/ (architektur.md, 8.6).
// Kein npm-Paket und kein Bündeln: Workers Builds braucht so keinen Zugriff auf GitHub.
// Aufruf: node tools/vendor-core.mjs <Pfad zu einem truegames-core-Checkout> <Git-Referenz, z. B. v0.6.0>
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const [repo, ref] = process.argv.slice(2);
if (!repo || !ref) { console.error('Aufruf: node tools/vendor-core.mjs <core-checkout> <ref>'); process.exit(1); }
// Client (Seite) nach src/vendor, Server-Teil (Worker) nach worker/vendor. Der Server-Teil liegt nicht in src/,
// damit er nicht in _site und im Cache des Service Workers landet.
const SETS = [
  { out: new URL('../src/vendor/truegames-core/', import.meta.url), files: ['client/diag.js', 'client/files.js', 'client/navigation.js', 'shared/diag.js', 'shared/engine.js', 'shared/rng.js', 'shared/names.js'] },
  { out: new URL('../worker/vendor/truegames-core/', import.meta.url), files: ['server/worker.js', 'shared/protocol.js', 'shared/crypto.js', 'shared/engine.js', 'shared/rng.js', 'shared/names.js'] },
];
const commit = execFileSync('git', ['-C', repo, 'rev-parse', `${ref}^{commit}`], { encoding: 'utf8' }).trim();
const version = execFileSync('git', ['-C', repo, 'show', `${commit}:version.txt`], { encoding: 'utf8' }).trim();
let count = 0;
for (const { out, files } of SETS) {
  for (const f of files) {
    const text = execFileSync('git', ['-C', repo, 'show', `${commit}:src/${f}`], { encoding: 'utf8' });
    mkdirSync(new URL(f.replace(/[^/]+$/, ''), out), { recursive: true });
    writeFileSync(new URL(f, out), text);
    count++;
  }
  writeFileSync(new URL('HERKUNFT.md', out), `# Kopie aus truegames-core

Nicht von Hand ändern. Neu erzeugen mit \`node tools/vendor-core.mjs <core-checkout> <ref>\`.

- Version: ${version}
- Commit: ${commit}
- Dateien: ${files.map((f) => `\`src/${f}\``).join(', ')}
`);
}
const FILES = { length: count };
console.log(`truegames-core ${version} (${commit.slice(0, 7)}) übernommen: ${FILES.length} Dateien`);
