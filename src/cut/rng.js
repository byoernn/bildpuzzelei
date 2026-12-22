// Zufall mit Startwert (spiel.md, 3.2). Nur Ganzzahl-Operationen: gleich auf jeder Engine.

/** Verteilt eine Zeichenkette auf vier 32-Bit-Zustände (cyrb128). */
export function hash128(str) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4; h2 ^= h1; h3 ^= h1; h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/** PRNG sfc32. Liefert Zahlen in [0, 1). */
export function sfc32(a, b, c, d) {
  return function next() {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

/** Strom für einen Zweck: aus Startwert und Name (knoten, kanten, lage, drehung). */
export function stream(seed, name) {
  const r = sfc32(...hash128(`${seed >>> 0}:${name}`));
  for (let i = 0; i < 12; i++) r(); // Anlauf
  const f = () => r();
  f.range = (lo, hi) => lo + (hi - lo) * r();
  f.sign = () => (r() < 0.5 ? 1 : -1);
  f.int = (n) => Math.floor(r() * n);
  return f;
}

/** Neuer zufälliger Startwert für ein neues Puzzle (spiel.md, 3.11). */
export function newSeed() {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0];
}
