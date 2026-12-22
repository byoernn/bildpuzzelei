// Schneide-Labor: zeigt das Kantennetz über dem Bild (spiel.md, Kapitel 11, M1).
import { cut, piecePath, netHash } from '../src/cut/index.js';
import { PIECE_COUNTS } from '../src/cut/layout.js';
import { newSeed } from '../src/cut/rng.js';

const $ = (id) => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
let img = null, net = null;

// Teilezahl-Knöpfe
for (const n of PIECE_COUNTS) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = n; b.dataset.n = n;
  b.onclick = () => { $('n').value = n; run(); };
  $('counts').append(b);
}

function sampleImage() {
  // Beispielbild ohne Datei: Landschaft mit Verlauf und Formen, damit Teile unterscheidbar sind.
  const c = new OffscreenCanvas(2048, 1365), g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 900); sky.addColorStop(0, '#f6a868'); sky.addColorStop(1, '#fde2c0');
  g.fillStyle = sky; g.fillRect(0, 0, 2048, 1365);
  g.fillStyle = '#ffe39a'; g.beginPath(); g.arc(1550, 300, 120, 0, 7); g.fill();
  g.fillStyle = '#6d84a6'; g.beginPath(); g.moveTo(0, 760);
  [[300, 380], [520, 600], [820, 250], [1150, 640], [1400, 450], [1700, 680], [2048, 420], [2048, 900], [0, 900]].forEach(([x, y]) => g.lineTo(x, y));
  g.fill();
  g.fillStyle = '#3e6a4e'; g.fillRect(0, 860, 2048, 140);
  const lake = g.createLinearGradient(0, 990, 0, 1365); lake.addColorStop(0, '#5f8fb8'); lake.addColorStop(1, '#253f66');
  g.fillStyle = lake; g.fillRect(0, 990, 2048, 375);
  for (let i = 0; i < 60; i++) { g.fillStyle = `hsl(${(i * 47) % 360} 60% 60% / .35)`; g.fillRect((i * 331) % 2048, 1000 + (i * 97) % 340, 160, 8); }
  return c.transferToImageBitmap();
}

async function loadFile(f) {
  const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
  const s = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
  img = s < 1 ? await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * s), resizeHeight: Math.round(bmp.height * s), resizeQuality: 'high' }) : bmp;
  run();
}

function run() {
  if (!img) img = sampleImage();
  if ($('seed').value === '') $('seed').value = newSeed();
  const opts = {
    w: img.width, h: img.height, n: Math.max(4, Math.min(1000, +$('n').value || 100)), seed: +$('seed').value >>> 0,
    extras: { randVerborgen: $('randVerborgen').checked, gleichfoermig: $('gleichfoermig').checked },
  };
  const t0 = performance.now();
  net = cut(opts);
  const ms = performance.now() - t0;
  for (const b of $('counts').children) if (b.dataset) b.setAttribute('aria-pressed', String(+b.dataset.n === opts.n));
  draw();
  $('info').textContent = [
    `Bild ${img.width} × ${img.height} px · gewünscht ${opts.n} · echt ${net.n} Teile (${net.c} × ${net.r})`,
    `Startwert ${net.seed} · Generator ${net.pattern} gen ${net.gen} · Prüfsumme ${netHash(net)}`,
    `Zeit ${ms.toFixed(1)} ms · Wiederholungen ${net.stats.retries} · flache Wellen ${net.stats.fallbacks} · gerade ersetzt ${net.stats.straight}`,
  ].join('\n');
}

function draw() {
  const view = document.querySelector('input[name=view]:checked').value;
  const gap = view === 'pieces' ? 0.25 : 0;
  const sx = 1 + gap, pad = Math.min(net.w, net.h) * 0.02;
  cv.width = Math.round(net.w * sx + 2 * pad); cv.height = Math.round(net.h * sx + 2 * pad);
  ctx.clearRect(0, 0, cv.width, cv.height);
  const lw = Math.max(1.5, net.w / 900);
  for (let i = 0; i < net.n; i++) {
    const p = net.pieces[i];
    const dx = pad + p.cx * gap, dy = pad + p.cy * gap;
    const path = new Path2D(piecePath(net, i, dx, dy));
    ctx.save(); ctx.clip(path); ctx.drawImage(img, dx, dy); ctx.restore();
    ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.stroke(path);
    if (view === 'pieces') { ctx.lineWidth = lw / 2; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.stroke(path); }
  }
}

// Messung für spiel.md 4.4: Netz erzeugen und alle Teile in eigene Leinwände schneiden.
async function bench() {
  if (!img) img = sampleImage();
  const rows = [];
  for (const n of [100, 300, 500, 1000]) {
    const t0 = performance.now();
    const nn = cut({ w: img.width, h: img.height, n, seed: 1 });
    const t1 = performance.now();
    const bmps = [];
    for (let i = 0; i < nn.n; i++) {
      const path = new Path2D(piecePath(nn, i));
      const bw = nn.w / nn.c * 1.9, bh = nn.h / nn.r * 1.9;
      const p = nn.pieces[i], ox = p.cx - bw / 2, oy = p.cy - bh / 2;
      const oc = new OffscreenCanvas(Math.ceil(bw), Math.ceil(bh)), g = oc.getContext('2d');
      g.translate(-ox, -oy); g.clip(path); g.drawImage(img, 0, 0);
      bmps.push(oc.transferToImageBitmap());
    }
    const t2 = performance.now();
    bmps.forEach((b) => b.close());
    rows.push(`${String(nn.n).padStart(4)} Teile: Netz ${(t1 - t0).toFixed(0)} ms, Schneiden ${(t2 - t1).toFixed(0)} ms`);
    $('info').textContent = 'Messung läuft …\n' + rows.join('\n');
    await new Promise((r) => setTimeout(r, 0));
  }
  $('info').textContent = `Messung (${navigator.userAgent})\n` + rows.join('\n');
}

$('file').onchange = (e) => e.target.files[0] && loadFile(e.target.files[0]);
$('sample').onclick = () => { img = sampleImage(); run(); };
$('roll').onclick = () => { $('seed').value = newSeed(); run(); };
$('bench').onclick = bench;
for (const id of ['n', 'seed', 'randVerborgen', 'gleichfoermig']) $(id).onchange = run;
document.querySelectorAll('input[name=view]').forEach((r) => (r.onchange = draw));
run();
