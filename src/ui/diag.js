// Diagnose (spiel.md, 6.8; truegames-core/docs/diagnose.md): standardmäßig aus, nur die Person schaltet sie ein.
// Das Spiel übergibt nie Bilder, Bildnamen oder Spielstände, nur technische Werte.
import { createDiag } from '../vendor/truegames-core/client/diag.js';
import { VERSION } from '../version.js';
import { t } from '../i18n/i18n.js';

export const diag = createDiag({ service: 'bildpuzzelei', version: VERSION });

let longtasks = null;

/** Band oben, solange die Diagnose läuft: Lauf-ID, „Datei speichern“, „Beenden“. */
function renderBand() {
  let band = document.getElementById('diag-band');
  if (!diag.active) {
    band?.remove();
    document.body.classList.remove('diag-on');
  } else {
    if (!band) {
      band = document.createElement('div');
      band.id = 'diag-band'; band.className = 'diag-band'; band.setAttribute('role', 'status');
      document.body.prepend(band);
    }
    document.body.classList.add('diag-on');
    // Die Lauf-ID kürzt sich nie, nur der Text davor (schmale Bildschirme)
    band.innerHTML = `<span class="text">${t('diag.band', { run: '' }).replace(/\s*$/, '')}</span><b class="run">${diag.run}</b>
      <button type="button" data-diag="save">${t('diag.save')}</button>
      <button type="button" data-diag="stop">${t('diag.stop')}</button>`;
    band.querySelector('[data-diag=save]').onclick = () => { if (diag.exportFile() === 'app') say(t('diag.toApp')); };
    band.querySelector('[data-diag=stop]').onclick = () => diag.stop();
  }
  // Tisch und Leiste rücken unter das Band
  globalThis.dispatchEvent(new Event('resize'));
}

function say(text) {
  const live = document.querySelector('.live[aria-live]');
  if (live) live.textContent = text;
}

/** Lange Aufgaben im Hauptthread (über 50 ms), wo der Browser sie meldet. */
function watchLongTasks() {
  longtasks?.disconnect(); longtasks = null;
  if (!diag.active || typeof PerformanceObserver === 'undefined' || !PerformanceObserver.supportedEntryTypes?.includes('longtask')) return;
  longtasks = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) if (e.duration >= 100) diag.metric('perf.longtask', Math.round(e.duration), 'ms');
  });
  longtasks.observe({ type: 'longtask' });
}

/** ?diag=1 in der Adresse: einmal nachfragen, dann den Parameter entfernen. */
function fromUrl() {
  const q = new URLSearchParams(location.search);
  if (q.get('diag') !== '1') return;
  if (!diag.active && confirm(t('diag.ask'))) diag.start();
  q.delete('diag');
  const rest = q.toString();
  history.replaceState(history.state, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
}

export function initDiag(onChange) {
  diag.on(() => { renderBand(); watchLongTasks(); onChange?.(); });
  if (diag.active) { renderBand(); watchLongTasks(); }
  fromUrl();
}

// ---------- Einträge des Spiels (nur technische Werte) ----------

/** Puzzle fertig geschnitten: Teilezahl, Muster, Zusätze und Dauer. Keine Bilddaten, nur ob eigenes Bild oder Startmotiv. */
export function diagPuzzle({ n, muster, extras, eigen, ms }) {
  if (!diag.active) return;
  const x = Object.entries(extras || {}).filter(([, v]) => v).map(([k]) => k).sort().join(',');
  diag.log('INFO', 'puzzle.start', `n=${n} muster=${muster} zusaetze=${x || '-'} bild=${eigen ? 'eigen' : 'motiv'}`);
  diag.metric('puzzle.build', Math.round(ms), 'ms');
}

export function diagSolved({ n, ms, tipps }) {
  if (diag.active) diag.log('INFO', 'puzzle.done', `n=${n} zeit_s=${Math.round(ms / 1000)} tipps=${tipps}`);
}

export function diagImageError(code) {
  if (diag.active) diag.log('WARN', 'image.error', `code=${code}`);
}

/** Zeichenzeit am Tisch: Mittelwert und schlechtester Wert je 5 s, nur wenn gezeichnet wurde. */
export function diagDrawTimer() {
  let sum = 0, cnt = 0, max = 0, t0 = performance.now();
  return (ms) => {
    if (!diag.active) return;
    sum += ms; cnt++; max = Math.max(max, ms);
    const now = performance.now();
    if (now - t0 < 5000) return;
    diag.metric('perf.draw', Math.round((sum / cnt) * 10) / 10, 'ms');
    diag.metric('perf.draw.max', Math.round(max), 'ms');
    sum = 0; cnt = 0; max = 0; t0 = now;
  };
}
