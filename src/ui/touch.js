/**
 * Berührungen auf el gehören dem Spiel, nicht dem Browser (spiel.md, 6.3). Ohne das hält Chromium einen schnellen
 * Wisch für Scrollen und verschluckt den nächsten Tipp, auch auf einem Knopf daneben. touch-action: none reicht nicht.
 * Folge: Aus Berührungen auf el entstehen kein click und kein dblclick mehr. Pointer Events kommen weiter an.
 */
export function ownTouch(el) {
  el.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
}
