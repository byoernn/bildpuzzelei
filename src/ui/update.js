// Neue Version (spiel.md, 6.9): Der Service Worker installiert sie im Hintergrund. Sonst gilt sie erst,
// wenn alle Fenster des Spiels geschlossen waren. Info und Messseite bieten einen Knopf, der sie sofort lädt.
import { t } from '../i18n/i18n.js';

/** Füllt box mit dem Knopf „Neue Version laden“, wenn eine neue Version wartet. Prüft dazu einmal beim Server nach. */
export async function updateBox(box) {
  const sw = navigator.serviceWorker;
  if (!box || !sw) return;
  const reg = await sw.getRegistration().catch(() => null);
  if (!reg) return;
  const show = () => {
    if (!reg.waiting || !sw.controller || !box.isConnected) return; // Erster Besuch: keine alte Version, nichts anzubieten
    box.innerHTML = `<p>${t('update.ready')}</p><button type="button" class="knopf haupt" data-act="update">${t('update.load')}</button>`;
    box.querySelector('[data-act=update]').onclick = () => {
      sw.addEventListener('controllerchange', () => location.reload(), { once: true });
      reg.waiting.postMessage('skipWaiting');
    };
  };
  show();
  reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', show));
  reg.update().catch(() => {}); // ohne Netz: nichts zu tun
}
