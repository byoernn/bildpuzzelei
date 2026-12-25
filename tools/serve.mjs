// Kleiner Server für die Entwicklung: liefert das Repo statisch aus. Aufruf: npm run lab
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { swSource } from './sw-build.mjs';

const root = new URL('..', import.meta.url).pathname;
const port = Number(process.env.PORT) || 8080;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json' };

createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/')) path += 'index.html';
  try {
    // sw.js wie im Build: mit Dateiliste und Version
    // SW_EXTRA (nur Tests): Datei, deren Inhalt an sw.js angehängt wird. So entsteht eine „neue Version“.
    const extra = path === '/sw.js' && process.env.SW_EXTRA ? await readFile(process.env.SW_EXTRA, 'utf8').catch(() => '') : '';
    // SW_ALT (nur Tests): Datei, in der ein Pfad steht. Der Server liefert ihn in anderer Fassung, wie bei einem halb verteilten Deploy.
    const alt = process.env.SW_ALT && path === (await readFile(process.env.SW_ALT, 'utf8').catch(() => '')).trim();
    const body = path === '/sw.js' ? swSource() + extra : alt ? await readFile(join(root, path), 'utf8') + '\n// alte Fassung\n' : await readFile(join(root, path));
    res.writeHead(200, { 'Cache-Control': 'no-cache', 'Content-Type': types[extname(path)] || 'application/octet-stream',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'" });
    res.end(body);
  } catch { res.writeHead(404); res.end('Nicht gefunden'); }
}).listen(port, () => console.log(`Spiel: http://localhost:${port}/  Labor: http://localhost:${port}/lab/`));
