// Messseite (spiel.md, 4.4 und 11): misst die Leistungsziele auf dem Gerät, auf dem sie läuft.
// Aufruf nur über die Adresse #/messen. Die Ergebnisse stehen auf der Seite und gehen als Messwerte an die Diagnose.
// Die Messung nutzt ein Startmotiv, nie ein eigenes Bild.
import { buildPuzzle, releasePieces } from '../render/pieces.js';
import { Table } from '../table/table.js';
import { TableView } from './table-view.js';
import { motive, motivBlob } from '../image/motive.js';
import { stream } from '../cut/rng.js';
import { deviceMaxPieces } from '../cut/layout.js';
import { diag } from './diag.js';
import { t } from '../i18n/i18n.js';
import { VERSION } from '../version.js';
import { updateBox } from './update.js';

const KEY = 'bp.messen';
const SECONDS = 4;

// Ziele aus spiel.md, 4.4: [schwach, gängig]; kleiner ist besser, außer bei fps
export const ROWS = [
  { k: 'cut100', unit: 'ms', goal: [1500, 500] },
  { k: 'cut500', unit: 'ms', goal: [5000, 2000] },
  { k: 'cut1000', unit: 'ms' },
  { k: 'cut1500', unit: 'ms' }, // nur Tablet und Desktop
  { k: 'pan', unit: 'fps', goal: [30, 60], more: true },
  { k: 'panLow', unit: 'fps' },
  { k: 'drag', unit: 'fps', goal: [30, 60], more: true },
  { k: 'dragLow', unit: 'fps' },
  { k: 'drawMs', unit: 'ms' },
  { k: 'memBitmaps', unit: 'MB', goal: [200, 300] },
  { k: 'memHeap', unit: 'MB' },
  { k: 'start', unit: 'ms', goal: [2000, 1000] },
];

const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch { return null; } };
const store = (s) => sessionStorage.setItem(KEY, JSON.stringify(s));

/** Geräteangaben ohne Kennung: Kerne, RAM-Klasse, Bildschirm, Pixeldichte. */
export function device() {
  const s = globalThis.screen || {};
  return `kerne=${navigator.hardwareConcurrency || '?'} ram=${navigator.deviceMemory || '?'} dpr=${Math.round((globalThis.devicePixelRatio || 1) * 100) / 100} schirm=${s.width || '?'}x${s.height || '?'} sw=${navigator.serviceWorker?.controller ? 1 : 0}`;
}

/** Bewertung eines Werts: 'gut' (Ziel gängig), 'ok' (Ziel schwach), 'schlecht' oder '' ohne Ziel. */
export function grade(row, v) {
  if (v == null || !row.goal) return '';
  const [weak, common] = row.goal;
  const ok = (lim) => (row.more ? v >= lim * 0.95 : v <= lim);
  return ok(common) ? 'gut' : ok(weak) ? 'ok' : 'schlecht';
}

const frame = () => new Promise((r) => requestAnimationFrame(r));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Bildfolge über SECONDS Sekunden; step(k) ändert vor jedem Bild den Zustand. */
async function frames(step) {
  const ts = [];
  const end = performance.now() + SECONDS * 1000;
  for (let k = 0; performance.now() < end; k++) { step(k); ts.push(await frame()); }
  const iv = ts.slice(1).map((x, i) => x - ts[i]).sort((a, b) => a - b);
  const fps = (ts.length - 1) / ((ts.at(-1) - ts[0]) / 1000);
  const p95 = iv[Math.floor(iv.length * 0.95)] || iv.at(-1);
  return { fps: Math.round(fps * 10) / 10, low: Math.round((1000 / p95) * 10) / 10 };
}

/** Alle Teile der Ablage rund um den Rahmen auf den Tisch legen (schlimmster Fall für das Zeichnen). */
function spread(table, seed) {
  const perm = [...table.tray];
  table.tray = [];
  for (const p of perm) table.inTray[p] = 0;
  table.scatter(perm, stream(seed, 'messen'));
}

async function cutOnce(blob, w, h, n) {
  const t0 = performance.now();
  const built = await buildPuzzle(blob, { w, h, n, seed: 4711, pattern: 'klassisch', extras: {} });
  return { ms: Math.round(performance.now() - t0), built };
}

/**
 * Bildschirm „Messen“.
 * @param ui { app, h, header, alive }
 */
export async function screenMessen(ui) {
  const st = load();
  if (st?.phase === 'start-done') { finish(st); }
  render(ui, load());
}

function render({ h, header }, st) {
  const res = st?.res || {};
  const rows = ROWS.filter((r) => r.k !== 'cut1500' || deviceMaxPieces() >= 1500).map((r) => {
    const v = res[r.k];
    const g = grade(r, v);
    const goal = r.goal ? `${r.more ? '≥' : '≤'} ${r.goal[1]} / ${r.goal[0]}` : '–';
    return `<tr class="${g}"><th scope="row">${t(`messen.${r.k}`)}</th><td>${v == null ? '–' : `${v} ${r.unit}`}</td><td>${goal}${r.goal ? ` ${r.unit}` : ''}</td><td>${g ? t(`messen.${g}`) : ''}</td></tr>`;
  }).join('');
  const done = st?.phase === 'fertig';
  const app = h(`${header(t('messen.title'))}<main class="messen">
      <p>${t('messen.intro')}</p>
      <p class="hinweis">${t('messen.diag')}</p>
      <button type="button" class="knopf haupt" data-act="messen" ${st?.phase && !done ? 'disabled' : ''}>${t(done ? 'messen.again' : 'messen.go')}</button>
      <p class="status" role="status">${done ? t('messen.done', { run: st.run || '–' }) : ''}</p>
      <table class="messwerte"><thead><tr><th>${t('messen.col.what')}</th><th>${t('messen.col.value')}</th><th>${t('messen.col.goal')}</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <p class="geraet">${t('info.version', { v: VERSION })} · ${st?.device || device()}</p><div class="update-box"></div>
    </main>`);
  updateBox(app.querySelector('.update-box'));
  app.querySelector('[data-act=messen]').onclick = () => run({ h, header });
}

async function run(ui) {
  if (!diag.active) diag.start();
  const st = { phase: 'lauf', res: {}, device: device(), run: diag.run };
  store(st);
  diag.log('INFO', 'bench.start', st.device);
  const status = (k) => { const el = document.querySelector('.messen .status'); if (el) el.textContent = t(`messen.step.${k}`); };
  try {
    const list = await motive();
    const blob = await motivBlob(list[0].id);
    const bmp = await createImageBitmap(blob);
    const w = bmp.width, h = bmp.height;
    bmp.close();

    // Schneiden: 100, 500 und 1000 Teile, auf Tablet und Desktop auch 1500, mit dem Worker wie im Spiel
    let keep = null;
    for (const n of [100, 500, 1000, 1500].filter((x) => x <= deviceMaxPieces())) {
      status(`cut${n}`);
      const { ms, built } = await cutOnce(blob, w, h, n);
      st.res[`cut${n}`] = ms;
      if (n === 500) keep = built;
      else { releasePieces(built.pieces); built.image.close?.(); }
      store(st);
    }

    // Speicher: Bitmaps der Teile bei 500 (Pixel × 4 Byte) und JS-Heap, wo der Browser ihn meldet
    st.res.memBitmaps = Math.round(keep.pieces.reduce((s, p) => s + p.bmp.width * p.bmp.height * 4 + p.mask.length, 0) / 1e5) / 10;
    if (performance.memory) st.res.memHeap = Math.round(performance.memory.usedJSHeapSize / 1e5) / 10;

    // Tisch mit 500 Teilen, alle Teile auf dem Tisch
    const table = new Table(keep.net, { drehen: false, seed: 4711 });
    spread(table, 4711);
    const view = new TableView(ui.app || document.getElementById('app'), {
      table, net: keep.net, pieces: keep.pieces, image: keep.image, ms: 0, view: null,
      onSave() {}, onMenu() {}, onHint() {}, onDone() {},
    });
    view.fitAll();
    let drawn = 0, drawSum = 0;
    for (const f of ['draw', 'drawDrag', 'drawPan']) {
      const orig = view.dr[f].bind(view.dr);
      view.dr[f] = (...a) => { const t0 = performance.now(); const r = orig(...a); drawSum += performance.now() - t0; drawn++; return r; };
    }
    await sleep(500);

    // Verschieben der Ansicht: jedes Bild zeichnet den ganzen Tisch neu
    status('pan');
    drawn = 0; drawSum = 0;
    view.mode = 'pan';
    const z = view.dr.view.zoom;
    const p = await frames((k) => { view.dr.view.x += Math.cos(k / 20) * 6 / z; view.dr.view.y += Math.sin(k / 20) * 6 / z; view.dirty = true; });
    st.res.pan = p.fps; st.res.panLow = p.low;
    view.mode = null;
    st.res.drawMs = drawn ? Math.round((drawSum / drawn) * 10) / 10 : null;
    store(st);

    // Ziehen eines Teils in der Mitte der Zeichenfolge
    status('drag');
    view.fitAll();
    await sleep(300);
    const g = table.order[Math.floor(table.order.length / 2)];
    const [sx, sy] = view.dr.toScreen(...table.toTable(g, table.cx[g], table.cy[g]));
    view.startDrag(g, sx, sy);
    const d = await frames((k) => {
      const dx = Math.cos(k / 15) * 4, dy = Math.sin(k / 15) * 4;
      table.move(g, dx / z, dy / z);
      view.dr.lift.cx += dx / z; view.dr.lift.cy += dy / z;
      view.dirty = true;
    });
    st.res.drag = d.fps; st.res.dragLow = d.low;
    view.dr.lift = null; view.mode = null;
    view.destroy();
    releasePieces(keep.pieces); keep.image.close?.();

    // Start: Seite neu laden, die Startseite misst die Zeit bis zum fertigen Bildschirm (app.js)
    status('start');
    st.phase = 'start';
    store(st);
    for (const [name, v] of Object.entries(st.res)) if (v != null) diag.metric(`bench.${name}`, v, ROWS.find((r) => r.k === name).unit);
    await sleep(300);
    history.replaceState(history.state, '', `${location.pathname}#/`);
    location.reload();
  } catch (e) {
    console.error(e);
    diag.log('ERROR', 'bench.error', String(e?.message || e).slice(0, 200));
    st.phase = 'fertig';
    store(st);
    render(ui, st);
  }
}

/** Nach dem Neuladen: Startzeit eintragen. Aufruf aus app.js nach dem ersten Bildschirm. */
export function startMeasured() {
  const st = load();
  if (st?.phase !== 'start') return false;
  st.res.start = Math.round(performance.now());
  st.device = device();
  st.phase = 'start-done';
  store(st);
  return true;
}

function finish(st) {
  diag.metric('bench.start', st.res.start, 'ms');
  diag.log('INFO', 'bench.done', `${st.device} ${ROWS.map((r) => `${r.k}=${st.res[r.k] ?? '-'}`).join(' ')}`);
  st.phase = 'fertig';
  st.run = diag.run;
  store(st);
}
