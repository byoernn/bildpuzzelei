// Material von Tisch, Rahmen und Ablage (spiel.md, 4.5): nahtlose Kacheln und weiches Licht, im Browser gerechnet.
// Keine Bilddateien. Fester Startwert: Der Tisch sieht jedes Mal gleich aus.
import { stream } from '../cut/rng.js';

export const TILE = 512; // Kachel in Gerätepixeln

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const smooth = (t) => t * t * (3 - 2 * t);

/** Nahtloses Rauschen: nx × ny Stützwerte, weich verbunden, Werte −1 bis 1. */
function noise(rng, nx, ny) {
  const g = Float32Array.from({ length: nx * ny }, () => rng() * 2 - 1);
  return (u, v) => { // u, v in 0..1
    const x = u * nx, y = v * ny, x0 = Math.floor(x), y0 = Math.floor(y), a = smooth(x - x0), b = smooth(y - y0);
    const at = (i, j) => g[(j % ny) * nx + (i % nx)];
    return (at(x0, y0) * (1 - a) + at(x0 + 1, y0) * a) * (1 - b) + (at(x0, y0 + 1) * (1 - a) + at(x0 + 1, y0 + 1) * a) * b;
  };
}

/** Helligkeit je Pixel um 0, etwa −0,2 bis 0,2. */
function felt(rng) {
  const f = new Float32Array(TILE * TILE), n1 = noise(rng, 5, 5), n2 = noise(rng, 24, 24);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const u = x / TILE, v = y / TILE;
    f[y * TILE + x] = 0.018 * n1(u, v) + 0.014 * n2(u, v) + 0.07 * (rng() - 0.5);
  }
  // Kurze Fasern in alle Richtungen
  for (let k = 0; k < 9000; k++) {
    let x = rng() * TILE, y = rng() * TILE, a = rng() * Math.PI * 2;
    const s = (rng() < 0.55 ? 1 : -1) * rng.range(0.03, 0.085), len = rng.range(6, 18), bend = rng.range(-0.12, 0.12);
    for (let i = 0; i < len; i++) {
      f[((y | 0) & (TILE - 1)) * TILE + ((x | 0) & (TILE - 1))] += s;
      a += bend; x = (x + Math.cos(a) + TILE) % TILE; y = (y + Math.sin(a) + TILE) % TILE;
    }
  }
  return f;
}

function wood(rng) {
  const f = new Float32Array(TILE * TILE), wave = noise(rng, 2, 5), broad = noise(rng, 2, 14), grain = noise(rng, 5, 110), fine = noise(rng, 14, 256);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const u = x / TILE, v = (y / TILE + 0.02 * wave(u, y / TILE) + 1) % 1; // leicht gewellte Maserung
    const g = grain(u, v);
    f[y * TILE + x] = 0.1 * broad(u, v) + 0.09 * g - 0.1 * Math.max(0, g - 0.45) + 0.05 * fine(u, v) + 0.02 * (rng() - 0.5);
  }
  return f;
}

const fields = {}, tiles = new Map();

/** Kachel aus Material (filz, holz) und Grundfarbe. strength skaliert die Zeichnung. */
export function tile(kind, color, strength = 1) {
  const key = `${kind}${color}${strength}`;
  let c = tiles.get(key);
  if (c) return c;
  const f = (fields[kind] ??= (kind === 'holz' ? wood : felt)(stream(7, kind)));
  const [r, g, b] = hex(color), img = new ImageData(TILE, TILE), d = img.data;
  for (let i = 0; i < f.length; i++) {
    const m = 1 + f[i] * strength;
    d[4 * i] = r * m; d[4 * i + 1] = g * m; d[4 * i + 2] = b * m; d[4 * i + 3] = 255;
  }
  c = document.createElement('canvas');
  c.width = c.height = TILE;
  c.getContext('2d').putImageData(img, 0, 0);
  tiles.set(key, c);
  return c;
}

/** Licht von oben und dunklerer Rand, klein gerechnet und weich vergrößert. warm, edge: Deckkraft. */
export function lightMap(w, h, warm, edge) {
  const c = document.createElement('canvas'), k = 128 / Math.max(w, h);
  c.width = Math.max(8, Math.round(w * k)); c.height = Math.max(8, Math.round(h * k));
  const x = c.getContext('2d'), W = c.width, H = c.height, R = Math.hypot(W, H);
  let g = x.createRadialGradient(W / 2, H * 0.22, 0, W / 2, H * 0.4, R * 0.62);
  g.addColorStop(0, `rgba(0,0,0,0)`); g.addColorStop(0.45, `rgba(12,8,4,${edge * 0.18})`); g.addColorStop(1, `rgba(12,8,4,${edge})`);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createRadialGradient(W / 2, H * 0.15, 0, W / 2, H * 0.15, R * 0.5);
  g.addColorStop(0, `rgba(255,236,196,${warm})`); g.addColorStop(1, 'rgba(255,236,196,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  return c;
}
