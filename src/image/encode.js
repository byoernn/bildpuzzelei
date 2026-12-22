// Bild vorbereiten (spiel.md, 2.2): Drehung nach EXIF, verkleinern, neu kodieren ohne Metadaten, Vorschaubild.
// Läuft im Worker (OffscreenCanvas) oder auf der Seite (Canvas). Keine DOM-Abhängigkeit außer makeCanvas.

export const MIN_SIDE = 300;
export const THUMB = 256;

export class ImageError extends Error {
  constructor(code) { super(code); this.code = code; }
}

/**
 * @param file Blob oder File
 * @param o { maxSide, makeCanvas(w, h), toBlob(canvas, type, quality) → Promise<Blob> }
 * @returns { blob, thumb, w, h, type }
 */
export async function prepareImage(file, o) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new ImageError('decode'); }
  try {
    const sw = bmp.width, sh = bmp.height;
    if (Math.min(sw, sh) < MIN_SIDE) throw new ImageError('small');
    const s = Math.min(1, o.maxSide / Math.max(sw, sh));
    const w = Math.round(sw * s), h = Math.round(sh * s);
    const blob = await encode(bmp, w, h, 0.9, o);
    const ts = THUMB / Math.max(w, h);
    const thumb = await encode(bmp, Math.max(1, Math.round(sw * ts)), Math.max(1, Math.round(sh * ts)), 0.8, o);
    return { blob, thumb, w, h, type: blob.type };
  } finally { bmp.close?.(); }
}

async function encode(bmp, w, h, q, o) {
  const c = o.makeCanvas(w, h), g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  // Schrittweise verkleinern: bessere Qualität als ein großer Schritt
  let src = bmp, cw = bmp.width, ch = bmp.height;
  while (cw / 2 > w && ch / 2 > h) {
    const nw = Math.round(cw / 2), nh = Math.round(ch / 2);
    const t = o.makeCanvas(nw, nh);
    t.getContext('2d').drawImage(src, 0, 0, nw, nh);
    src = t; cw = nw; ch = nh;
  }
  g.drawImage(src, 0, 0, w, h);
  // WebP, sonst JPEG (Safari kodiert kein WebP und liefert dann PNG)
  let blob = await o.toBlob(c, 'image/webp', q);
  if (!blob || blob.type !== 'image/webp') blob = await o.toBlob(c, 'image/jpeg', q);
  return blob;
}
