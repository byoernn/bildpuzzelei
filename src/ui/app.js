// Seite mit Hash-Routen (spiel.md, 6.1).
import { cut } from '../cut/index.js';
import { PIECE_COUNTS, maxPiecesFor } from '../cut/layout.js';
import { newSeed } from '../cut/rng.js';
import { Table } from '../table/table.js';
import { buildPuzzle, releasePieces } from '../render/pieces.js';
import { TableView, formatTime } from './table-view.js';
import { db, newId, persistent } from '../store/db.js';
import { settings } from '../store/settings.js';
import { motive, motivBlob, thumbUrl } from '../image/motive.js';
import { t, initLang, setLang, lang } from '../i18n/i18n.js';
import { drawHero, dayNumber } from './hero.js';

const app = document.getElementById('app');
const EXTRAS = ['drehen', 'randVerborgen', 'gleichfoermig'];
let current = null; // aktiver Bildschirm mit optionalem leave()

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const h = (html) => { app.innerHTML = html; return app; };

function header(title, back = '#/') {
  return `<header class="kopf"><a class="zurueck" href="${back}" aria-label="${t('nav.back')}">‹</a><h1>${esc(title)}</h1></header>`;
}

// ---------- Start ----------

const MARK = `<svg class="zeichen" viewBox="0 0 64 64" aria-hidden="true"><path d="M12 22h14c-2.6-4.4-1.6-10 6-10s8.6 5.6 6 10h14v13c4.4-2.6 10-1.6 10 6s-5.6 8.6-10 6v13H38c2.6-4.4 1.6-9-6-9s-8.6 4.6-6 9H12z"/></svg>`;

async function screenStart() {
  const list = await motive();
  const day = dayNumber();
  const daily = list[day % list.length];
  const all = await db.all('puzzle').catch(() => []);
  const open = all.filter((r) => !r.fertig).sort((a, b) => b.datum - a.datum).slice(0, 4);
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
        <div class="weiter">${open.map((r) => {
          const pct = r.total ? Math.round((100 * r.placed) / r.total) : 0;
          return `<a class="karte" href="#/puzzle/${r.id}">
            <img src="${thumbUrl(r.bild.motiv)}" alt="" loading="lazy">
            <span class="balken" data-p="${pct}"></span>
            <span class="karte-text"><b>${r.placed || 0} / ${r.total || r.n}</b><small>${formatTime(r.ms)}</small></span>
          </a>`;
        }).join('')}</div>
      </section>` : ''}
      ${themen.map((th) => {
        const items = list.filter((m) => m.thema === th);
        if (!items.length) return '';
        return `<section class="reihe"><h2>${t(`thema.${th}`)}</h2><div class="band">${items.map((m) => `
          <a class="kachel" href="#/neu/motiv/${encodeURIComponent(m.id)}">
            <img src="${thumbUrl(m.id)}" alt="" loading="lazy" decoding="async"><span>${title(m)}</span></a>`).join('')}</div></section>`;
      }).join('')}
      <nav class="fuss">
        <a class="knopf" href="#/puzzle">${t('start.mine')}</a>
        <a class="knopf" href="#/info">${t('start.info')}</a>
      </nav>
    </main>`);
  // Fortschritt per CSSOM: style-Attribute im HTML verbietet die CSP.
  for (const b of app.querySelectorAll('.balken')) b.style.setProperty('--p', `${b.dataset.p}%`);
  const wrap = app.querySelector('.held-bild');
  const img = await createImageBitmap(await motivBlob(daily.id));
  const draw = () => drawHero(wrap, img, day);
  draw();
  const ro = new ResizeObserver(draw);
  ro.observe(wrap);
  current = { leave() { ro.disconnect(); img.close(); } };
}

// ---------- Bild wählen ----------

async function screenBild() {
  const list = await motive();
  const themen = ['landschaft', 'tiere', 'stadt', 'kunst'];
  h(`${header(t('bild.title'))}
    <main class="bild">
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

async function screenNeu(motivId) {
  const list = await motive();
  const m = list.find((x) => x.id === motivId);
  if (!m) { location.hash = '#/bild'; return; }
  h(`${header(t('neu.title'), '#/bild')}<main class="neu"><div class="lade">…</div></main>`);
  const blob = await motivBlob(m.id);
  const img = await createImageBitmap(blob);
  const W = img.width, H = img.height, maxN = maxPiecesFor(W, H);
  const s0 = settings.get();
  const st = {
    n: Math.min(s0.n || 100, maxN),
    extras: { drehen: false, randVerborgen: false, gleichfoermig: false, ...(s0.extras || {}) },
    seed: newSeed(),
  };
  const main = app.querySelector('main');
  main.innerHTML = `
    <div class="vorschau-gross"><canvas></canvas></div>
    <section class="einstellungen">
      <fieldset><legend>${t('neu.count')}</legend>
        <div class="zahlen">${PIECE_COUNTS.filter((n) => n <= maxN).map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}</div>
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
  main.querySelector('.vorschau-gross').style.aspectRatio = `${W} / ${H}`;

  const render = () => {
    const net = cut({ w: W, h: H, n: st.n, seed: st.seed, extras: st.extras });
    const box = main.querySelector('.vorschau-gross').getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const s = Math.min(box.width / W, (box.height || 400) / H);
    cv.width = Math.round(W * s * dpr); cv.height = Math.round(H * s * dpr);
    cv.style.width = `${W * s}px`; cv.style.height = `${H * s}px`;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.drawImage(img, 0, 0, W * s, H * s);
    drawLines(g, net, s);
    main.querySelector('.echt').textContent = t('neu.real', { n: net.n, c: net.c, r: net.r })
      + ((navigator.deviceMemory || 4) <= 2 && net.n >= 700 ? ` ${t('neu.many')}` : '');
    for (const b of main.querySelectorAll('[data-n]')) b.setAttribute('aria-pressed', String(+b.dataset.n === st.n));
    input.value = st.n;
    for (const c of main.querySelectorAll('[data-x]')) {
      const x = c.dataset.x;
      c.checked = x === 'knifflig' ? EXTRAS.every((k) => st.extras[k]) : st.extras[x];
    }
  };
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.n) { st.n = +b.dataset.n; render(); }
    else if (b.dataset.act === 'roll') { st.seed = newSeed(); render(); }
    else if (b.dataset.act === 'go') {
      b.disabled = true;
      settings.set({ n: st.n, extras: st.extras });
      const id = await createPuzzle({ motiv: m.id }, W, H, st.n, st.extras, st.seed);
      location.hash = `#/puzzle/${id}`;
    }
  });
  input.addEventListener('change', () => { st.n = Math.max(4, Math.min(maxN, Math.round(+input.value) || 4)); render(); });
  main.addEventListener('change', (e) => {
    const x = e.target.dataset?.x;
    if (!x) return;
    if (x === 'knifflig') for (const k of EXTRAS) st.extras[k] = e.target.checked;
    else st.extras[x] = e.target.checked;
    render();
  });
  const ro = new ResizeObserver(() => render());
  ro.observe(main.querySelector('.vorschau-gross'));
  current = { leave() { ro.disconnect(); img.close(); } };
}

async function createPuzzle(bild, w, h, n, extras, seed) {
  const id = newId();
  await db.put('puzzle', {
    id, bild, ausschnitt: null, muster: 'klassisch', gen: 1, n, extras: { ...extras }, seed, w, h,
    stand: null, view: null, ms: 0, datum: Date.now(), fertig: false, placed: 0, total: 0,
  });
  settings.set({ last: id });
  return id;
}

// ---------- Tisch ----------

async function screenPuzzle(id) {
  const rec = await db.get('puzzle', id).catch(() => null);
  if (!rec) { h(`${header(t('app.title'))}<main class="fehler"><p>${t('error.load')}</p></main>`); return; }
  settings.set({ last: id });
  h(`<div class="schneiden" role="status"><p>${t('tisch.cutting', { k: 0, n: '…' })}</p><progress max="1" value="0"></progress></div>`);
  const msg = app.querySelector('.schneiden p'), bar = app.querySelector('progress');
  let left = false;
  current = { leave() { left = true; } };
  const blob = await motivBlob(rec.bild.motiv);
  const params = { w: rec.w, h: rec.h, n: rec.n, seed: rec.seed, pattern: rec.muster, extras: rec.extras };
  const built = await buildPuzzle(blob, params, (k, n) => {
    msg.textContent = t('tisch.cutting', { k, n }); bar.max = n; bar.value = k;
  });
  if (left) { releasePieces(built.pieces); built.image.close?.(); return; }
  const { net, pieces, image } = built;
  let table;
  try { table = new Table(net, { drehen: rec.extras.drehen, seed: rec.seed }, rec.stand || undefined); }
  catch { table = new Table(net, { drehen: rec.extras.drehen, seed: rec.seed }); }

  let saveTimer = 0, view = null;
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
    onMenu: () => openMenu(view, save),
    onDone: () => showDone(rec, view),
  });
  if (!persistent) toast(t('error.storage'));
  if (new URLSearchParams(location.search).has('test')) globalThis.__bp = { table, view, net, rec, save };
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
      <label class="schalter"><input type="checkbox" ${view.dr.ghost ? 'checked' : ''}> <span><b>${t('tisch.ghost')}</b></span></label>
      <fieldset class="farben"><legend>${t('tisch.bg')}</legend>${['filz', 'holz', 'hell'].map((k) => `
        <button type="button" class="farbe farbe-${k}" data-bg="${k}" aria-pressed="${view.dr.bg === k}">${t(`bg.${k}`)}</button>`).join('')}</fieldset>
      <a class="knopf" href="#/bild">${t('start.new')}</a>
      <a class="knopf" href="#/puzzle">${t('start.mine')}</a>
      <a class="knopf" href="#/">${t('nav.home')}</a>
      <button type="button" class="knopf haupt">${t('start.continue')}</button>
    </div>`;
  const close = () => { d.remove(); view.paused = false; view.lastTick = performance.now(); };
  d.querySelector('input').addEventListener('change', (e) => { view.dr.ghost = e.target.checked; settings.set({ ghost: view.dr.ghost }); view.dirty = true; });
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

function showDone(rec, view) {
  const d = document.createElement('div');
  d.className = 'ueberlage ergebnis';
  d.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="done-t">
      <h2 id="done-t">${t('done.title')}</h2>
      <p>${t('done.text', { n: view.table.n, time: formatTime(view.ms) })}</p>
      <button type="button" class="knopf haupt" data-act="again">${t('done.again')}</button>
      <a class="knopf" href="#/bild">${t('done.new')}</a>
      <button type="button" class="knopf leise" data-act="close">✕</button>
    </div>`;
  d.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.act === 'close') d.remove();
    if (b?.dataset.act === 'again') {
      const id = await createPuzzle(rec.bild, rec.w, rec.h, rec.n, rec.extras, newSeed());
      location.hash = `#/puzzle/${id}`;
    }
  });
  view.root.append(d);
}

// ---------- Meine Puzzle ----------

async function screenMine() {
  const all = (await db.all('puzzle')).sort((a, b) => b.datum - a.datum);
  h(`${header(t('mine.title'))}<main class="meine">${all.length ? `<ul>${all.map((r) => {
    const pct = r.total ? Math.round((100 * r.placed) / r.total) : 0;
    return `<li><a href="#/puzzle/${r.id}"><img src="${thumbUrl(r.bild.motiv)}" alt="" loading="lazy">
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
  const list = await motive();
  h(`${header(t('info.title'))}<main class="info">
    <label>${t('info.lang')} <select><option value="de">Deutsch</option><option value="en">English</option></select></label>
    <h2>${t('info.privacy')}</h2><p>${t('info.privacy.text')}</p><p>${t('info.age')}</p>
    <h2>${t('info.sources')}</h2>
    <ul class="quellen">${list.map((m) => `<li><b>${esc(m.titel[lang] || m.titel.de)}</b> – ${esc(m.urheber)}.
      ${t('info.license')}: ${esc(m.lizenz)}${m.hinweis ? ` (${esc(m.hinweis)})` : ''}. <a href="${esc(m.quelle)}" rel="noopener noreferrer" target="_blank">${esc(new URL(m.quelle).hostname)}</a></li>`).join('')}</ul>
    <button type="button" class="knopf leise" data-act="reset">${t('info.reset')}</button>
  </main>`);
  const sel = app.querySelector('select');
  sel.value = lang;
  sel.addEventListener('change', () => { setLang(sel.value); screenInfo(); });
  app.querySelector('[data-act=reset]').addEventListener('click', async () => {
    if (!confirm(t('info.reset.confirm'))) return;
    await db.clear();
    settings.clear();
    location.hash = '#/';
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
  current?.leave?.();
  current = null;
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  document.title = t('app.title');
  try {
    if (parts[0] === 'bild') await screenBild();
    else if (parts[0] === 'neu' && parts[1] === 'motiv') await screenNeu(parts[2]);
    else if (parts[0] === 'puzzle' && parts[1]) await screenPuzzle(parts[1]);
    else if (parts[0] === 'puzzle') await screenMine();
    else if (parts[0] === 'info') await screenInfo();
    else await screenStart();
  } catch (e) {
    console.error(e);
    h(`${header(t('app.title'))}<main class="fehler"><p>${t('error.load')}</p></main>`);
  }
  app.querySelector('h1, .dialog button, a')?.focus?.({ preventScroll: true });
}

initLang();
addEventListener('hashchange', route);
route();
