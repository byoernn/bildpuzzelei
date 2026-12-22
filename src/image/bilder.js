// Eigene Bilder und Bildquellen der Puzzle (spiel.md, 2 und 7).
import { db, newId } from '../store/db.js';
import { prepareImage, ImageError } from './encode.js';
import { motivBlob, thumbUrl } from './motive.js';

export { ImageError };

export function maxSide() {
  return (navigator.deviceMemory || 4) <= 2 ? 1600 : 2048;
}

let worker = null, seq = 0;

/** Bereitet eine Datei vor: im Worker, sonst auf der Seite. */
export async function prepare(file) {
  const ms = maxSide();
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && 'convertToBlob' in OffscreenCanvas.prototype) {
    try {
      worker ??= new Worker(new URL('./image-worker.js', import.meta.url), { type: 'module' });
      const id = ++seq;
      const r = await new Promise((resolve, reject) => {
        const on = (e) => { if (e.data.id === id) { worker.removeEventListener('message', on); resolve(e.data); } };
        worker.addEventListener('message', on);
        worker.onerror = (e) => { worker.removeEventListener('message', on); worker = null; reject(e); };
        worker.postMessage({ id, file, maxSide: ms });
      });
      if (r.ok) return r;
      if (r.code === 'small' || r.code === 'decode') throw new ImageError(r.code);
    } catch (e) {
      if (e instanceof ImageError) throw e;
      console.warn('Bild-Worker fehlgeschlagen, bereite auf der Seite vor', e);
    }
  }
  return prepareImage(file, {
    maxSide: ms,
    makeCanvas: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
    toBlob: (c, type, quality) => new Promise((r) => c.toBlob(r, type, quality)),
  });
}

/** Speichert ein eigenes Bild. Beim ersten Bild bittet das Spiel um dauerhaften Speicher (spiel.md, 7.4). */
export async function importImage(file) {
  const r = await prepare(file);
  const id = newId();
  await db.put('bilder', { id, blob: r.blob, thumb: r.thumb, w: r.w, h: r.h, herkunft: 'eigen', datum: Date.now() });
  try { if (!(await navigator.storage?.persisted?.())) await navigator.storage?.persist?.(); } catch { /* egal */ }
  return id;
}

export async function ownImages() {
  return (await db.all('bilder')).sort((a, b) => b.datum - a.datum);
}

/** Bilddatei zu einer Bildquelle { motiv } oder { eigen }. */
export async function blobFor(bild) {
  if (bild.motiv) return motivBlob(bild.motiv);
  const r = await db.get('bilder', bild.eigen);
  if (!r) throw new Error('Bild fehlt');
  return r.blob;
}

// Objekt-URLs der Vorschaubilder; sie leben, solange die Seite offen ist.
const urls = new Map();
export async function thumbFor(bild) {
  if (bild.motiv) return thumbUrl(bild.motiv);
  if (urls.has(bild.eigen)) return urls.get(bild.eigen);
  const r = await db.get('bilder', bild.eigen).catch(() => null);
  if (!r) return '';
  const u = URL.createObjectURL(r.thumb);
  urls.set(bild.eigen, u);
  return u;
}

export function forgetThumb(id) {
  const u = urls.get(id);
  if (u) { URL.revokeObjectURL(u); urls.delete(id); }
}

/** Löscht ein eigenes Bild und alle Puzzle damit. */
export async function deleteImage(id) {
  for (const p of await db.all('puzzle')) if (p.bild?.eigen === id) await db.delete('puzzle', p.id);
  await db.delete('bilder', id);
  forgetThumb(id);
}
