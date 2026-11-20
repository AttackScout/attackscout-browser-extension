// Page de réglages : saisie, remplacement et retrait de la clé d'API. La clé
// reste dans chrome.storage.local (jamais synchronisée) et n'est jamais
// réaffichée en entier.

import { SITE_ORIGIN } from "../config.js";
import { freeKeyUrl } from "../lib/links.js";
import { localize } from "../lib/i18n.js";
import { clearKey, isValidKey, keyPrefix, loadKey, saveKey } from "../lib/keys.js";

/** @param {{ doc: Document, chromeApi: any, siteOrigin?: string }} deps */
export async function initOptions({ doc, chromeApi, siteOrigin = SITE_ORIGIN }) {
  const i18n = chromeApi.i18n;
  const t = (name, subs) => i18n.getMessage(name, subs);
  const storage = chromeApi.storage.local;
  localize(doc, i18n);
  doc.documentElement.lang = i18n.getUILanguage();

  const form = /** @type {HTMLFormElement} */ (doc.getElementById("key-form"));
  const input = /** @type {HTMLInputElement} */ (doc.getElementById("key"));
  const current = /** @type {HTMLElement} */ (doc.getElementById("current"));
  const status = /** @type {HTMLElement} */ (doc.getElementById("status"));
  const remove = /** @type {HTMLButtonElement} */ (doc.getElementById("remove"));
  const create = /** @type {HTMLAnchorElement} */ (doc.getElementById("create-key"));
  // Lien ouvert dans un nouvel onglet, sur clic seulement.
  create.href = freeKeyUrl(siteOrigin);
  create.target = "_blank";
  create.rel = "noopener noreferrer";

  const say = (text, isError = false) => {
    status.textContent = text;
    status.className = isError ? "error" : "ok";
    status.setAttribute("role", isError ? "alert" : "status");
  };

  async function refresh() {
    const key = await loadKey(storage);
    current.textContent = key ? t("optionsCurrent", [keyPrefix(key)]) : t("optionsNone");
    remove.hidden = !key;
    create.hidden = !!key;
  }

  async function save() {
    const value = input.value.trim();
    if (!isValidKey(value)) {
      say(t("optionsInvalid"), true);
      return;
    }
    await saveKey(storage, value);
    input.value = "";
    say(t("optionsSaved"));
    await refresh();
  }

  async function removeKey() {
    await clearKey(storage);
    say(t("optionsRemoved"));
    await refresh();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    void save();
  });
  remove.addEventListener("click", () => void removeKey());
  await refresh();
  return { save, removeKey };
}
