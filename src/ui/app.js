// Seite mit Hash-Routen (spiel.md, 6.1).
import { cut, PATTERNS } from '../cut/index.js';
import { PIECE_COUNTS, maxPiecesFor, gridFor, deviceMaxPieces } from '../cut/layout.js';
import { newSeed } from '../cut/rng.js';
import { Table } from '../table/table.js';
import { buildPuzzle, releasePieces } from '../render/pieces.js';
import { TableView, formatTime } from './table-view.js';
import { db, newId, persistent } from '../store/db.js';
import { settings } from '../store/settings.js';
import { motive, motivBlob, thumbUrl } from '../image/motive.js';
import { importImage, ownImages, blobFor, thumbFor, deleteImage, ImageError } from '../image/bilder.js';
import { CropView, ASPECTS } from './crop.js';
import { ensureProgress, solved, clearProgress } from '../store/progress.js';
import { soundOn, setSound, stats as soundStats } from './sound.js';
import { t, initLang, setLang, lang } from '../i18n/i18n.js';
import { diag, initDiag, diagPuzzle, diagSolved, diagImageError } from './diag.js';
import { drawHero, dayNumber } from './hero.js';
import { screenMessen, startMeasured } from './messen.js';
import { VERSION } from '../version.js';
import { updateBox } from './update.js';

const app = document.getElementById('app');
const EXTRAS = ['drehen', 'randVerborgen', 'gleichfoermig'];
let current = null; // aktiver Bildschirm mit optionalem leave()

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const h = (html) => { app.innerHTML = html; return app; };

// Jeder Seitenwechsel bekommt eine neue Nummer. Ein Bildschirm, der noch lädt, während der nächste beginnt,
// darf danach nichts mehr zeichnen. Sonst überschreibt eine langsame Startseite den neuen Bildschirm.
let routeTok = 0;
const alive = () => { const tok = routeTok; return () => tok === routeTok; };

function header(title, back = '#/') {
  return `<header class="kopf"><a class="zurueck" href="${back}" aria-label="${t('nav.back')}">‹</a><h1>${esc(title)}</h1></header>`;
}

// ---------- Start ----------

const MARK = `<svg class="zeichen" viewBox="0 0 64 64" aria-hidden="true"><path d="M12 22h14c-2.6-4.4-1.6-10 6-10s8.6 5.6 6 10h14v13c4.4-2.6 10-1.6 10 6s-5.6 8.6-10 6v13H38c2.6-4.4 1.6-9-6-9s-8.6 4.6-6 9H12z"/></svg>`;

async function screenStart() {
  const live = alive();
  const list = await motive();
  const day = dayNumber();
  const daily = list[day % list.length];
  const all = await db.all('puzzle').catch(() => []);
  const open = all.filter((r) => !r.fertig).sort((a, b) => b.datum - a.datum).slice(0, 4);
  const thumbs = await Promise.all(open.map((r) => thumbFor(r.bild)));
  const own = (await ownImages().catch(() => [])).slice(0, 8);
  const ownThumbs = await Promise.all(own.map((b) => thumbFor({ eigen: b.id })));
  if (!live()) return;
  const themen = ['landschaft', 'tiere', 'stadt', 'kunst'];
  const title = (m) => esc(m.titel[lang] || m.titel.de);
  h(`<main class="start">
      <header class="marke">
        ${MARK}<div><h1>${t('app.title')}</h1><p>${t('app.tagline')}</p></div>
        <a class="rund" href="#/info" aria-label="${t('start.info')}">i</a>
      </header>
      <a class="held" href="#/neu/motiv/${encodeURIComponent(daily.id)}">
        <div class="held-bild"><canvas class="held-canvas" aria-hidden="true"></canvas><canvas class="held-teil" hidden aria-hidden="true"></canvas></div>
        <div class="held-text">
          <span class="etikett">${t('start.daily')}</span>
          <h2>${title(daily)}</h2>
          <span class="knopf haupt">${t('start.play')}</span>
        </div>
      </a>
      ${open.length ? `<section class="reihe">
        <h2>${t('start.continue')}</h2>
        <div class="weiter">${open.map((r, i) => {
          const pct = r.total ? Math.round((100 * r.placed) / r.total) : 0;
          return `<a class="karte" href="#/puzzle/${r.id}">
            <img src="${thumbs[i]}" alt="" loading="lazy">
            <span class="balken" data-p="${pct}"></span>
            <span class="karte-text"><b>${r.placed || 0} / ${r.total || r.n}</b><small>${formatTime(r.ms)}</small></span>
          </a>`;
        }).join('')}</div>
      </section>` : ''}
      <section class="reihe eigen">
        <h2>${t('bild.own')}</h2>
        <div class="band">
          ${pickButtons()}
          ${own.map((b, i) => `<a class="kachel" href="#/neu/eigen/${b.id}"><img src="${ownThumbs[i]}" alt="" loading="lazy"><span>${new Date(b.datum).toLocaleDateString(lang)}</span></a>`).join('')}
        </div>
      </section>
      ${themen.map((th) => {
        const items = list.filter((m) => m.thema === th);
        if (!items.length) return '';
        return `<section class="reihe"><h2>${t(`thema.${th}`)}</h2><div class="band">${items.map((m) => `
          <a class="kachel" href="#/neu/motiv/${encodeURIComponent(m.id)}">
            <img src="${thumbUrl(m.id)}" alt="" loading="lazy" decoding="async"><span>${title(m)}</span></a>`).join('')}</div></section>`;
      }).join('')}
      <nav class="fuss">
        <a class="knopf" href="#/puzzle">${t('start.mine')}</a>
        <a class="knopf" href="#/bilder">${t('bilder.title')}</a>
        <a class="knopf" href="#/info">${t('start.info')}</a>
      </nav>
    </main>`);
  // Fortschritt per CSSOM: style-Attribute im HTML verbietet die CSP.
  for (const b of app.querySelectorAll('.balken')) b.style.setProperty('--p', `${b.dataset.p}%`);
  const wrap = app.querySelector('.held-bild');
  const img = await createImageBitmap(await motivBlob(daily.id));
  if (!live()) return;
  const draw = () => drawHero(wrap, img, day);
  draw();
  const ro = new ResizeObserver(draw);
  ro.observe(wrap);
  current = { leave() { ro.disconnect(); img.close(); } };
}

// ---------- Bild wählen ----------

/** Zwei Kacheln für Galerie und Kamera (spiel.md, 2.1). Die Dateiauswahl hängt am label. */
function pickButtons() {
  return `
    <label class="kachel waehlen"><span class="symbol" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9.5" r="1.8"/><path d="M4 17l5-5 4 4 3-3 4 4"/></svg></span><span>${t('bild.gallery')}</span>
      <input type="file" accept="image/*" data-pick hidden></label>
    <label class="kachel waehlen"><span class="symbol" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/></svg></span><span>${t('bild.camera')}</span>
      <input type="file" accept="image/*" capture="environment" data-pick hidden></label>`;
}

async function screenBild() {
  const live = alive();
  const list = await motive();
  const own = await ownImages().catch(() => []);
  const ownThumbs = await Promise.all(own.map((b) => thumbFor({ eigen: b.id })));
  if (!live()) return;
  const themen = ['landschaft', 'tiere', 'stadt', 'kunst'];
  h(`${header(t('bild.title'))}
    <main class="bild">
      <h2>${t('bild.own')}</h2>
      <div class="kacheln">${pickButtons()}${own.map((b, i) => `
        <a class="kachel" href="#/neu/eigen/${b.id}"><img src="${ownThumbs[i]}" alt="" loading="lazy"><span>${new Date(b.datum).toLocaleDateString(lang)}</span></a>`).join('')}</div>
      <p class="hinweis">${t('bild.private')}</p>
      <h2>${t('bild.motive')}</h2>
      ${themen.map((th) => {
        const items = list.filter((m) => m.thema === th);
        if (!items.length) return '';
        return `<h3>${t(`thema.${th}`)}</h3><div class="kacheln">${items.map((m) => `
          <a class="kachel" href="#/neu/motiv/${encodeURIComponent(m.id)}">
            <img src="${thumbUrl(m.id)}" alt="" loading="lazy" decoding="async">
            <span>${esc(m.titel[lang] || m.titel.de)}</span>
          </a>`).join('')}</div>`;
      }).join('')}
    </main>`);
}

/** Importiert eine Datei und öffnet den Bildschirm Einstellen. */
async function importAndOpen(file) {
  if (!file || (file.type && !file.type.startsWith('image/'))) { toast(t('bild.err.type')); return; }
  const busy = document.createElement('div');
  busy.className = 'ueberlage bitte';
  busy.innerHTML = `<div class="dialog" role="status"><p>${t('bild.preparing')}</p><progress></progress></div>`;
  document.body.append(busy);
  try {
    const id = await importImage(file);
    go(`#/neu/eigen/${id}`);
  } catch (e) {
    console.warn(e);
    diagImageError(e instanceof ImageError ? e.code : 'other');
    toast(e instanceof ImageError && e.code === 'small' ? t('bild.err.small') : t('bild.err.decode'));
  } finally { busy.remove(); }
}

// ---------- Meine Bilder ----------

async function screenBilder() {
  const live = alive();
  const own = await ownImages().catch(() => []);
  const thumbs = await Promise.all(own.map((b) => thumbFor({ eigen: b.id })));
  let est = '';
  try {
    const e = await navigator.storage?.estimate?.();
    if (e?.usage != null) est = t('bilder.usage', { mb: (e.usage / 1048576).toFixed(1) });
  } catch { /* egal */ }
  if (!live()) return;
  h(`${header(t('bilder.title'))}<main class="bilder">
    <div class="kacheln">${pickButtons()}${own.map((b, i) => `
      <div class="kachel">
        <a href="#/neu/eigen/${b.id}"><img src="${thumbs[i]}" alt=""></a>
        <span>${b.w} × ${b.h} · ${new Date(b.datum).toLocaleDateString(lang)}</span>
        <button type="button" class="knopf leise" data-del="${b.id}">${t('mine.delete')}</button>
      </div>`).join('')}</div>
    ${own.length ? '' : `<p>${t('bilder.empty')}</p>`}
    <p class="hinweis">${est} ${t('bild.private')}</p>
  </main>`);
  app.querySelector('main').addEventListener('click', async (e) => {
    const id = e.target.closest('[data-del]')?.dataset.del;
    if (!id || !confirm(t('bilder.confirm'))) return;
    await deleteImage(id);
    screenBilder();
  });
}

// ---------- Einstellen ----------

function drawLines(ctx, net, s) {
  ctx.lineWidth = Math.max(1, 1.2);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  for (const e of net.edges) {
    const p = e.pts;
    ctx.moveTo(p[0] * s, p[1] * s);
    if (p.length === 4) ctx.lineTo(p[2] * s, p[3] * s);
    else for (let j = 2; j < p.length; j += 6) ctx.bezierCurveTo(p[j] * s, p[j + 1] * s, p[j + 2] * s, p[j + 3] * s, p[j + 4] * s, p[j + 5] * s);
  }
  ctx.stroke();
}

async function screenNeu(bild) {
  const live = alive();
  h(`${header(t('neu.title'), '#/bild')}<main class="neu"><div class="lade">…</div></main>`);
  let blob;
  try { blob = await blobFor(bild); } catch { if (live()) go('#/bild'); return; }
  const img = await createImageBitmap(blob);
  if (!live()) return;
  const W = img.width, H = img.height;
  // Obergrenze des Geräts: 1500 nur auf Tablet und Desktop (spiel.md, 3.3). Knöpfe darüber erscheinen gar nicht.
  const limit = deviceMaxPieces(), counts = PIECE_COUNTS.filter((n) => n <= limit);
  let crop = { x: 0, y: 0, w: W, h: H }, maxN = maxPiecesFor(W, H, limit);
  const s0 = settings.get();
  const st = {
    n: Math.min(s0.n || 100, maxN),
    extras: { drehen: false, randVerborgen: false, gleichfoermig: false, ...(s0.extras || {}) },
    seed: newSeed(),
  };
  const main = app.querySelector('main');
  main.innerHTML = `
    <div class="vorschau-spalte">
      <div class="vorschau-gross"><canvas></canvas></div>
      <div class="formate" role="group" aria-label="${t('neu.crop')}">${Object.keys(ASPECTS).map((k) => `
        <button type="button" data-aspect="${k}" aria-pressed="${k === 'frei'}">${k === 'frei' ? t('neu.crop.free') : k}</button>`).join('')}</div>
    </div>
    <section class="einstellungen">
      <fieldset><legend>${t('neu.count')}</legend>
        <div class="zahlen">${counts.map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}</div>
        <label class="eigene">${t('neu.custom')} <input type="number" inputmode="numeric" min="4" max="${maxN}" step="1"></label>
        <p class="echt" aria-live="polite"></p>
      </fieldset>
      <fieldset><legend>${t('neu.extras')}</legend>
        ${[...EXTRAS, 'knifflig'].map((x) => `
          <label class="schalter"><input type="checkbox" data-x="${x}"> <span><b>${t(`extra.${x}`)}</b><small>${t(`extra.${x}.hint`)}</small></span></label>`).join('')}
      </fieldset>
      <div class="aktionen">
        <button type="button" class="knopf" data-act="roll">${t('neu.roll')}</button>
        <button type="button" class="knopf haupt" data-act="go">${t('neu.go')}</button>
      </div>
    </section>`;
  const cv = main.querySelector('canvas'), input = main.querySelector('input[type=number]');

  const box = main.querySelector('.vorschau-gross');
  const cropView = new CropView(cv, img, crop, (r, final) => {
    crop = r;
    maxN = maxPiecesFor(r.w, r.h, limit);
    if (final) render(); else info();
  });
  // Echte Teilezahl sofort, auch beim Ziehen (spiel.md, 2.3)
  const info = () => {
    const n = Math.min(st.n, maxN);
    const g = gridFor(crop.w, crop.h, n);
    main.querySelector('.echt').textContent = t('neu.real', { n: g.n, c: g.c, r: g.r })
      + ((navigator.deviceMemory || 4) <= 2 && g.n >= 700 ? ` ${t('neu.many')}` : '');
    for (const b of main.querySelectorAll('[data-n]')) {
      b.setAttribute('aria-pressed', String(+b.dataset.n === st.n));
      b.disabled = +b.dataset.n > maxN;
    }
    input.max = maxN;
    input.value = n;
  };
  const render = () => {
    const n = Math.min(st.n, maxN);
    const net = cut({ w: crop.w, h: crop.h, n, seed: st.seed, extras: st.extras });
    const r = box.getBoundingClientRect();
    cropView.layout(r.width, r.height || 400);
    cropView.draw(net);
    info();
    for (const c of main.querySelectorAll('[data-x]')) {
      const x = c.dataset.x;
      c.checked = x === 'knifflig' ? EXTRAS.every((k) => st.extras[k]) : st.extras[x];
    }
  };
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.n) { st.n = +b.dataset.n; render(); }
    else if (b.dataset.aspect) {
      for (const x of main.querySelectorAll('[data-aspect]')) x.setAttribute('aria-pressed', String(x === b));
      cropView.setAspect(b.dataset.aspect);
    }
    else if (b.dataset.act === 'roll') { st.seed = newSeed(); render(); }
    else if (b.dataset.act === 'go') {
      b.disabled = true;
      settings.set({ n: st.n, extras: st.extras });
      const full = crop.x === 0 && crop.y === 0 && crop.w === W && crop.h === H;
      const id = await createPuzzle(bild, full ? null : crop, crop.w, crop.h, Math.min(st.n, maxN), st.extras, st.seed);
      go(`#/puzzle/${id}`);
    }
  });
  input.addEventListener('change', () => { st.n = Math.max(4, Math.min(maxN, Math.round(+input.value) || 4)); render(); });
  main.querySelector('.vorschau-gross').style.aspectRatio = `${W} / ${H}`;
  main.addEventListener('change', (e) => {
    const x = e.target.dataset?.x;
    if (!x) return;
    if (x === 'knifflig') for (const k of EXTRAS) st.extras[k] = e.target.checked;
    else st.extras[x] = e.target.checked;
    render();
  });
  const ro = new ResizeObserver(() => render());
  ro.observe(box);
  current = { leave() { ro.disconnect(); img.close(); } };
}

async function createPuzzle(bild, ausschnitt, w, h, n, extras, seed) {
  const id = newId();
  await db.put('puzzle', {
    id, bild, ausschnitt, muster: 'klassisch', gen: 1, n, extras: { ...extras }, seed, w, h,
    stand: null, view: null, ms: 0, datum: Date.now(), fertig: false, placed: 0, total: 0,
  });
  settings.set({ last: id });
  return id;
}

// ---------- Tisch ----------

async function screenPuzzle(id) {
  const live = alive();
  const rec = await db.get('puzzle', id).catch(() => null);
  if (!live()) return;
  if (!rec) { h(`${header(t('app.title'))}<main class="fehler"><p>${t('error.load')}</p></main>`); return; }
  settings.set({ last: id });
  h(`<div class="schneiden" role="status"><p>${t('tisch.cutting', { k: 0, n: '…' })}</p><progress max="1" value="0"></progress></div>`);
  const msg = app.querySelector('.schneiden p'), bar = app.querySelector('progress');
  let left = false;
  current = { leave() { left = true; } };
  let blob;
  try { blob = await blobFor(rec.bild); } catch { if (live()) h(`${header(t('app.title'))}<main class="fehler"><p>${t('error.image')}</p></main>`); return; }
  const params = { w: rec.w, h: rec.h, n: rec.n, seed: rec.seed, pattern: rec.muster, extras: rec.extras };
  const tb = performance.now();
  const built = await buildPuzzle(blob, params, (k, n) => {
    msg.textContent = t('tisch.cutting', { k, n }); bar.max = n; bar.value = k;
  }, rec.ausschnitt);
  if (left) { releasePieces(built.pieces); built.image.close?.(); return; }
  const { net, pieces, image } = built;
  diagPuzzle({ n: net.pieces.length, muster: rec.muster, extras: rec.extras, eigen: !!rec.bild.eigen, ms: performance.now() - tb });
  let table;
  try { table = new Table(net, { drehen: rec.extras.drehen, seed: rec.seed }, rec.stand || undefined); }
  catch { table = new Table(net, { drehen: rec.extras.drehen, seed: rec.seed }); }

  let saveTimer = 0, view = null, neu = [];
  const save = async () => {
    clearTimeout(saveTimer);
    if (!view) return;
    Object.assign(rec, {
      stand: table.serialize(), view: view.viewState(), ms: Math.round(view.ms), datum: Date.now(),
      fertig: table.isDone(), placed: table.placed(), total: table.n,
    });
    try { await db.put('puzzle', rec); } catch (e) { console.warn('Speichern fehlgeschlagen', e); }
  };
  const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 500); };

  view = new TableView(app, {
    table, net, pieces, image, ms: rec.ms, view: rec.view,
    onSave: saveSoon,
    onSaveNow: save,
    onMenu: () => openMenu(view, save),
    onHint: () => { rec.tipps = (rec.tipps || 0) + 1; saveSoon(); },
    onSolved: () => {
      // Nur das erste Lösen zählt. Beim Neuladen eines fertigen Puzzles zählt nichts.
      if (!rec.gezaehlt) {
        rec.gezaehlt = true;
        neu = solved({ n: table.n, eigen: !!rec.bild.eigen, extras: rec.extras, tipps: rec.tipps || 0 });
        diagSolved({ n: table.n, ms: view.ms, tipps: rec.tipps || 0 });
      }
      save();
    },
    onDone: () => showDone(rec, view, neu),
  });
  if (!persistent) toast(t('error.storage'));
  if (new URLSearchParams(location.search).has('test')) globalThis.__bp = { table, view, net, rec, save, sound: soundStats };
  if (table.isDone()) { view.finished = true; view.dr.whole = true; view.dirty = true; showDone(rec, view); }
  current = {
    leave() {
      save();
      view.destroy();
      releasePieces(pieces);
      image.close?.();
      delete globalThis.__bp;
    },
  };
}

function openMenu(view, save) {
  view.paused = true;
  const d = document.createElement('div');
  d.className = 'ueberlage';
  d.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="${t('tisch.menu')}">
      <label class="schalter"><input type="checkbox" data-set="ghost" ${view.dr.ghost ? 'checked' : ''}> <span><b>${t('tisch.ghost')}</b></span></label>
      <label class="schalter"><input type="checkbox" data-set="ton" ${soundOn() ? 'checked' : ''}> <span><b>${t('info.sound')}</b></span></label>
      <fieldset class="farben"><legend>${t('tisch.bg')}</legend>${['filz', 'holz', 'hell'].map((k) => `
        <button type="button" class="farbe farbe-${k}" data-bg="${k}" aria-pressed="${view.dr.bg === k}">${t(`bg.${k}`)}</button>`).join('')}</fieldset>
      <a class="knopf" href="#/bild">${t('start.new')}</a>
      <a class="knopf" href="#/puzzle">${t('start.mine')}</a>
      <a class="knopf" href="#/">${t('nav.home')}</a>
      <button type="button" class="knopf haupt">${t('start.continue')}</button>
    </div>`;
  const close = () => { d.remove(); view.paused = false; view.lastTick = performance.now(); };
  d.querySelector('[data-set=ghost]').addEventListener('change', (e) => { view.dr.ghost = e.target.checked; settings.set({ ghost: view.dr.ghost }); view.dirty = true; });
  d.querySelector('[data-set=ton]').addEventListener('change', (e) => setSound(e.target.checked));
  d.addEventListener('click', (e) => {
    const bg = e.target.closest('[data-bg]')?.dataset.bg;
    if (bg) {
      view.dr.setBackground(bg); settings.set({ bg }); view.dirty = true;
      for (const x of d.querySelectorAll('[data-bg]')) x.setAttribute('aria-pressed', String(x.dataset.bg === bg));
      return;
    }
    if (e.target === d || e.target.closest('button')) close(); if (e.target.closest('a')) { save(); close(); } });
  view.root.append(d);
  d.querySelector('button').focus();
}

/** Art des Puzzles für das Ergebnis: Muster (erst ab dem zweiten Muster) und Zusätze, „Knifflig“ bei allen dreien. */
function puzzleKind(rec) {
  const on = EXTRAS.filter((x) => rec.extras?.[x]);
  const parts = [];
  if (Object.keys(PATTERNS).length > 1) parts.push(t(`muster.${rec.muster}`));
  if (on.length === EXTRAS.length) parts.push(t('extra.knifflig'));
  else parts.push(...on.map((x) => t(`extra.${x}`)));
  return parts.join(' · ');
}

/** Lizenz in der gewählten Sprache. quellen.json speichert „gemeinfrei“ oder eine SPDX-Kennung (bleibt). */
function licenseName(l) { return l === 'gemeinfrei' ? t('info.publicDomain') : l; }

/** Neue Erfolge in einer Zeile. Mehrere stehen aufklappbar darunter, damit die Karte klein bleibt (spiel.md, 6.10). */
function achievementsHtml(neu) {
  const name = (a) => `<b>${esc(lang === 'en' ? a.en : a.de)}</b>`;
  if (neu.length < 2) return neu.map((a) => `<p class="erfolg">🏆 ${t('done.achievement')}: ${name(a)}</p>`).join('');
  return `<details class="erfolg"><summary>🏆 ${t('done.achievements', { n: neu.length })}</summary><ul>${neu.map((a) => `<li>${name(a)}</li>`).join('')}</ul></details>`;
}

function showDone(rec, view, neu = []) {
  const d = document.createElement('div');
  d.className = 'ueberlage ergebnis';
  const kind = puzzleKind(rec);
  d.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="done-t" aria-describedby="done-d">
      <button type="button" class="zu" data-act="close" aria-label="${t('done.close')}" title="${t('done.close')}">✕</button>
      <h2 id="done-t">${t('done.title')}</h2>
      <p id="done-d">${t('done.text', { n: view.table.n, time: formatTime(view.ms) })}${rec.tipps ? ` ${rec.tipps === 1 ? t('done.hint1') : t('done.hints', { n: rec.tipps })}` : ''}${kind ? `<br><span class="art">${esc(kind)}</span>` : ''}</p>
      ${achievementsHtml(neu)}
      <div class="paar"><button type="button" class="knopf haupt" data-act="again">${t('done.again')}</button>
      <a class="knopf" href="#/bild">${t('done.new')}</a></div>
    </div>`;
  // Schließen zeigt das fertige Bild; Escape wirkt wie ✕. Der Fokus geht danach zurück auf den Tisch.
  const close = () => { d.remove(); document.removeEventListener('keydown', onKey); view.showBeside(null); view.canvas.focus({ preventScroll: true }); };
  const onKey = (e) => { if (e.key === 'Escape' && d.isConnected) close(); };
  document.addEventListener('keydown', onKey);
  d.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.act === 'close') close();
    if (b?.dataset.act === 'again' && !b.disabled) {
      b.disabled = true; // Doppeltipp legt sonst zwei Puzzle an
      const id = await createPuzzle(rec.bild, rec.ausschnitt, rec.w, rec.h, rec.n, rec.extras, newSeed());
      go(`#/puzzle/${id}`);
    }
  });
  view.root.append(d);
  const beside = () => view.showBeside(d.querySelector('.dialog'));
  beside();
  d.querySelector('details')?.addEventListener('toggle', beside);
  d.querySelector('[data-act=again]').focus({ preventScroll: true });
}

// ---------- Meine Puzzle ----------

async function screenMine() {
  const live = alive();
  const all = (await db.all('puzzle')).sort((a, b) => b.datum - a.datum);
  const thumbs = await Promise.all(all.map((r) => thumbFor(r.bild)));
  if (!live()) return;
  h(`${header(t('mine.title'))}<main class="meine">${all.length ? `<ul>${all.map((r, i) => {
    const pct = r.total ? Math.round((100 * r.placed) / r.total) : 0;
    return `<li><a href="#/puzzle/${r.id}"><img src="${thumbs[i]}" alt="" loading="lazy">
        <span><b>${r.total || r.n} · ${r.fertig ? t('mine.done') : `${pct} %`}</b><small>${new Date(r.datum).toLocaleDateString(lang)} · ${formatTime(r.ms)}</small></span></a>
        <button type="button" class="knopf leise" data-del="${r.id}">${t('mine.delete')}</button></li>`;
  }).join('')}</ul>` : `<p>${t('mine.empty')}</p>`}</main>`);
  app.querySelector('main').addEventListener('click', async (e) => {
    const id = e.target.closest('[data-del]')?.dataset.del;
    if (!id || !confirm(t('mine.confirm'))) return;
    await db.delete('puzzle', id);
    screenMine();
  });
}

// ---------- Info ----------

async function screenInfo() {
  const live = alive();
  const list = await motive();
  if (!live()) return;
  h(`${header(t('info.title'))}<main class="info">
    <label>${t('info.lang')} <select><option value="de">Deutsch</option><option value="en">English</option></select></label>
    <label class="schalter"><input type="checkbox" data-set="ton" ${soundOn() ? 'checked' : ''}> <span><b>${t('info.sound')}</b><small>${t('info.sound.hint')}</small></span></label>
    ${'vibrate' in navigator ? `<label class="schalter"><input type="checkbox" data-set="vibrate" ${settings.get().vibrate !== false ? 'checked' : ''}> <span><b>${t('info.vibrate')}</b><small>${t('info.vibrate.hint')}</small></span></label>` : ''}
    <h2>${t('info.privacy')}</h2><p>${t('info.privacy.text')}</p><p>${t('info.age')}</p>
    <h2>${t('diag.title')}</h2>
    <label class="schalter"><input type="checkbox" id="diag-toggle" ${diag.active ? 'checked' : ''}> <span><b>${t('diag.toggle')}</b><small>${t('diag.hint')}</small></span></label>
    <p class="hinweis">${t('info.privacy.diag')}</p>
    <h2>${t('info.sources')}</h2>
    <ul class="quellen">${list.map((m) => `<li><b>${esc(m.titel[lang] || m.titel.de)}</b> – ${esc(m.urheber)}.
      ${t('info.license')}: ${esc(licenseName(m.lizenz))}${m.hinweis ? ` (${esc(m.hinweis.replace('Maler', t('info.painter')))})` : ''}. <a href="${esc(m.quelle)}" rel="noopener noreferrer" target="_blank">${esc(new URL(m.quelle).hostname)}</a></li>`).join('')}</ul>
    <button type="button" class="knopf leise" data-act="reset">${t('info.reset')}</button>
    <p class="version">${t('info.version', { v: VERSION })}</p><div class="update-box"></div>
  </main>`);
  updateBox(app.querySelector('.update-box'));
  const sel = app.querySelector('select');
  sel.value = lang;
  sel.addEventListener('change', () => { setLang(sel.value); screenInfo(); });
  app.querySelector('[data-set=ton]').addEventListener('change', (e) => setSound(e.target.checked));
  app.querySelector('#diag-toggle').addEventListener('change', (e) => { if (e.target.checked) diag.start(); else diag.stop(); });
  app.querySelector('[data-set=vibrate]')?.addEventListener('change', (e) => {
    settings.set({ vibrate: e.target.checked });
    if (e.target.checked) navigator.vibrate?.(10);
  });
  app.querySelector('[data-act=reset]').addEventListener('click', async () => {
    if (!confirm(t('info.reset.confirm'))) return;
    await db.clear();
    settings.clear();
    clearProgress();
    go('#/');
  });
}

// ---------- Router ----------

function toast(text) {
  const d = document.createElement('div');
  d.className = 'toast'; d.textContent = text;
  document.body.append(d);
  setTimeout(() => d.remove(), 5000);
}

async function route() {
  routeTok += 1;
  const live = alive();
  current?.leave?.();
  current = null;
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  document.title = t('app.title');
  try {
    if (parts[0] === 'bild') await screenBild();
    else if (parts[0] === 'neu' && parts[1] === 'motiv') await screenNeu({ motiv: parts[2] });
    else if (parts[0] === 'neu' && parts[1] === 'eigen') await screenNeu({ eigen: parts[2] });
    else if (parts[0] === 'bilder') await screenBilder();
    else if (parts[0] === 'puzzle' && parts[1]) await screenPuzzle(parts[1]);
    else if (parts[0] === 'puzzle') await screenMine();
    else if (parts[0] === 'info') await screenInfo();
    else if (parts[0] === 'messen') await screenMessen({ app, h, header });
    else await screenStart();
  } catch (e) {
    console.error(e);
    if (!live()) return;
    h(`${header(t('app.title'))}<main class="fehler"><p>${t('error.load')}</p></main>`);
  }
  if (!live()) return;
  // Fokus auf die Überschrift: Screenreader lesen den neuen Bildschirm, ohne sichtbaren Fokusring auf einem Knopf.
  const h1 = app.querySelector('h1');
  if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
}

// Dateiauswahl, Einfügen und Ziehen (spiel.md, 2.1). Nicht auf dem Tisch.
const onTable = () => /^#\/puzzle\/./.test(location.hash);
document.addEventListener('change', (e) => {
  if (e.target.matches?.('input[data-pick]') && e.target.files?.[0]) { importAndOpen(e.target.files[0]); e.target.value = ''; }
});
document.addEventListener('paste', (e) => {
  if (onTable()) return;
  const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
  if (f) { e.preventDefault(); importAndOpen(f); }
});
document.addEventListener('dragover', (e) => { if (!onTable() && e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
document.addEventListener('drop', (e) => {
  if (onTable()) return;
  const f = e.dataTransfer?.files?.[0];
  if (f) { e.preventDefault(); importAndOpen(f); }
});

initLang();
ensureProgress();
// Diagnose: Band und ?diag=1. Auf der Info-Seite den Schalter nachziehen.
initDiag(() => { if (location.hash.startsWith('#/info')) route(); });
// Service Worker für den Start ohne Netz (architektur.md, 8.4)
// Auf localhost nur mit ?sw, sonst sieht man beim Entwickeln alte Dateien aus dem Cache.
const devHost = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && (!devHost || new URLSearchParams(location.search).has('sw'))) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service Worker nicht registriert', e));
}
// ---------- Verlauf wie in einer App (spiel.md, 6.1) ----------
// Der Verlauf hat höchstens zwei Einträge: Startseite und aktueller Bildschirm.
// „Zurück“ führt von jedem Bildschirm zur Startseite, von dort aus dem Spiel.
const isRoot = (hash) => /^#?\/?$/.test(hash);

function go(hash) {
  if (hash === location.hash) return;
  if (isRoot(hash)) {
    if (history.state?.bp === 'sub') history.back(); // hashchange zeichnet die Startseite
    else location.replace(hash);
  } else if (isRoot(location.hash)) {
    history.pushState({ bp: 'sub' }, '', hash);
    route();
  } else {
    history.replaceState({ bp: 'sub' }, '', hash);
    route();
  }
}

// Alle internen Links laufen über go()
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});

// Direkter Aufruf eines Bildschirms (Lesezeichen, Neuladen): Startseite darunter legen
if (!isRoot(location.hash) && history.state?.bp !== 'sub') {
  const target = location.hash;
  history.replaceState({ bp: 'root' }, '', '#/');
  history.pushState({ bp: 'sub' }, '', target);
}

addEventListener('hashchange', route);
// Messseite (messen.js): nach dem Neuladen die Zeit bis zur fertigen Startseite eintragen, dann zurück zur Messseite
route().then(() => { if (startMeasured()) location.replace(`${location.pathname}#/messen`); });
