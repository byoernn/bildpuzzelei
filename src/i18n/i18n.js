// Texte auf Deutsch und Englisch (spiel.md, 1). Fehlt ein Schlüssel, erscheint er selbst.
import de from './de.js';
import en from './en.js';
import { settings } from '../store/settings.js';

const TABLES = { de, en };
export let lang = 'de';

export function initLang() {
  const s = settings.get().lang;
  lang = s && TABLES[s] ? s : (navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en';
  document.documentElement.lang = lang;
}

export function setLang(l) { settings.set({ lang: l }); initLang(); }

export function t(key, vars) {
  let s = TABLES[lang][key] ?? TABLES.de[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}
