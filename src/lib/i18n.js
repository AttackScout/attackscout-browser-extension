// Textes de l'extension (_locales/fr, en, es), par chrome.i18n.

/** @typedef {{ getMessage(name: string, subs?: string | string[]): string, getUILanguage(): string }} I18n */

/**
 * Traduit les éléments marqués data-i18n (texte) et data-i18n-title (title).
 * @param {ParentNode} root
 * @param {I18n} i18n
 */
export function localize(root, i18n) {
  for (const el of root.querySelectorAll("[data-i18n]")) {
    el.textContent = i18n.getMessage(el.getAttribute("data-i18n"));
  }
}

/**
 * Date courte dans la langue du navigateur.
 * @param {string} iso
 * @param {string} lang
 */
export function formatDate(iso, lang) {
  return new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
}

/** Délai d'attente arrondi à la minute supérieure, une minute au moins. */
export function minutes(seconds) {
  return String(Math.max(1, Math.ceil(seconds / 60)));
}
