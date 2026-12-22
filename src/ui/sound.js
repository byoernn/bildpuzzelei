// Töne (spiel.md, 6.7): im Browser erzeugt mit Web Audio, ohne Audiodateien.
// Leise und kurz. Abschaltbar unter Info und im Menü des Tisches (Einstellung „ton“).
import { settings } from '../store/settings.js';

let ctx = null, master = null, noise = null;
export const stats = { played: {} }; // für Tests

export function soundOn() { return settings.get().ton !== false; }

function setup(c) {
  const m = c.createGain();
  m.gain.value = 0.9;
  m.connect(c.destination);
  // 0,25 s weißes Rauschen für die Holz-Klicks
  const n = c.createBuffer(1, Math.round(c.sampleRate * 0.25), c.sampleRate);
  const d = n.getChannelData(0);
  let s = 0x2545f491;
  for (let i = 0; i < d.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; d[i] = ((s >>> 0) / 4294967296) * 2 - 1; }
  return [m, n];
}

/** Muss in einer Nutzer-Geste laufen (pointerdown): Browser erlauben Ton erst danach. */
export function unlock() {
  if (!soundOn()) return;
  try {
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      [master, noise] = setup(ctx);
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
}

/** Rendert einen Ton ohne Lautsprecher (für Tests und zum Anhören). Gibt Float32Array und Abtastrate zurück. */
export async function renderSound(name, seconds = 0.8, rate = 44100) {
  const saved = [ctx, master, noise];
  const off = new OfflineAudioContext(1, Math.round(seconds * rate), rate);
  try {
    ctx = off; [master, noise] = setup(off);
    SOUNDS[name](0.005);
  } finally { [ctx, master, noise] = saved; }
  const buf = await off.startRendering();
  return { data: buf.getChannelData(0), rate };
}

function tone(type, f0, f1, t0, dur, gain) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

function click(freq, q, t0, dur, gain) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise;
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0); src.stop(t0 + dur + 0.02);
}

const SOUNDS = {
  // Teil wird angehoben: sehr leises Rascheln
  lift: (t) => click(3200, 0.8, t, 0.035, 0.3),
  // Drehen: kurzes, helles Ticken
  turn: (t) => click(2600, 2, t, 0.03, 0.9),
  // Einrasten: Holzklick wie Karton auf Karton
  snap: (t) => { click(1500, 3, t, 0.05, 1.2); tone('sine', 820, 560, t, 0.07, 0.22); },
  // Im Rahmen eingerastet: etwas tiefer und voller
  frame: (t) => { click(1100, 3, t, 0.06, 1.2); tone('sine', 620, 440, t, 0.1, 0.3); },
  // Fertig: kleiner Dur-Dreiklang
  done: (t) => { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone('triangle', f, f, t + i * 0.11, 0.5, 0.16)); },
};

export function play(name) {
  if (!soundOn() || !ctx || ctx.state !== 'running' || document.hidden) return;
  try {
    SOUNDS[name](ctx.currentTime + 0.005);
    stats.played[name] = (stats.played[name] || 0) + 1;
  } catch { /* kein Ton, kein Problem */ }
}

/** Ton ein oder aus. Beim Einschalten gleich freigeben (läuft in einem Klick). */
export function setSound(on) {
  settings.set({ ton: on });
  if (on) unlock(); else ctx?.suspend?.();
}
