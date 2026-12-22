// Startmotive aus public/motive (spiel.md, 8).
const BASE = new URL('../../public/motive/', import.meta.url);
let list = null;

export async function motive() {
  list ??= fetch(new URL('quellen.json', BASE)).then((r) => r.json());
  return list;
}
export const thumbUrl = (id) => new URL(`${id}.thumb.webp`, BASE).href;
export const imageUrl = (id) => new URL(`${id}.webp`, BASE).href;

export async function motivBlob(id) {
  const r = await fetch(imageUrl(id));
  if (!r.ok) throw new Error(`Motiv ${id}: HTTP ${r.status}`);
  return r.blob();
}
