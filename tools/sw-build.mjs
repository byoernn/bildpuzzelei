// Erzeugt sw.js mit Dateiliste, Fingerabdrücken und Version (Prüfsumme über alle Dateien). Genutzt von build-site.mjs und serve.mjs.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { stamp } from './sw-hashes.mjs';

const root = new URL('..', import.meta.url);
const SKIP = /(^|\/)\.|\.md$/;

function walk(dir, out) {
  for (const name of readdirSync(new URL(dir, root)).sort()) {
    const p = `${dir}${name}`;
    if (SKIP.test(p)) continue;
    if (statSync(new URL(p, root)).isDirectory()) walk(`${p}/`, out); else out.push(p);
  }
  return out;
}

/** Alle Dateien, die das Spiel ohne Netz braucht. Das Labor gehört nicht dazu. */
export function precacheFiles() {
  return ['index.html', 'manifest.webmanifest', ...walk('src/', []), ...walk('public/', [])];
}

/** index.html ist über './' erreichbar und geht nur in die Prüfsumme ein, nicht in den Cache. */
function cached(files) {
  return ['./', ...files.filter((f) => f !== 'index.html')];
}

export function swSource() {
  const files = precacheFiles();
  const h = createHash('sha256');
  h.update(readFileSync(new URL('sw.js', root))); // auch eine Änderung am Service Worker selbst ergibt eine neue Version
  for (const f of files) { h.update(f); h.update(readFileSync(new URL(f, root))); }
  const version = h.digest('hex').slice(0, 12);
  const src = readFileSync(new URL('sw.js', root), 'utf8');
  const fill = (text, from, to) => { if (!text.includes(from)) throw new Error(`Marke in sw.js fehlt: ${from}`); return text.replace(from, () => to); };
  const listed = fill(fill(src, "const VERSION = 'dev';", `const VERSION = '${version}';`), 'const FILES = [];', `const FILES = ${JSON.stringify(cached(files))};`);
  return stamp(listed, (f) => readFileSync(new URL(f, root)));
}
