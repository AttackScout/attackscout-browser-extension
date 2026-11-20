// Manifeste (Manifest V3) de chaque paquet. Une seule base de code pour
// Firefox et Edge (Chromium).

/** Identifiant Firefox (gecko) : fixé une fois pour toutes à la première publication. */
export const GECKO_ID = "browser-extension@attackscout.com";

/**
 * Politique de sécurité des pages de l'extension : rien d'extérieur, sauf
 * l'appel à l'API AttackScout.
 * @param {string} apiOrigin
 */
export function extensionCsp(apiOrigin) {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self'",
    `connect-src ${apiOrigin}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/**
 * Motif d'accès à l'API, sans port (les motifs des deux navigateurs n'en
 * acceptent pas ; un motif sans port couvre tous les ports).
 * @param {string} apiOrigin
 */
export function hostPermission(apiOrigin) {
  const u = new URL(apiOrigin);
  return `${u.protocol}//${u.hostname}/*`;
}

/**
 * @param {"edge" | "firefox"} target
 * @param {{ version: string, apiOrigin: string }} opts
 */
export function buildManifest(target, { version, apiOrigin }) {
  /** @type {Record<string, any>} */
  const m = {
    manifest_version: 3,
    name: "__MSG_extName__",
    short_name: "__MSG_extShortName__",
    description: "__MSG_extDescription__",
    version,
    default_locale: "en",
    icons: { 16: "icons/icon-16.png", 32: "icons/icon-32.png", 48: "icons/icon-48.png", 128: "icons/icon-128.png" },
    action: {
      default_title: "__MSG_actionTitle__",
      default_popup: "popup.html",
      default_icon: { 16: "icons/icon-16.png", 32: "icons/icon-32.png" },
    },
    options_ui: { page: "options.html", open_in_tab: true },
    // activeTab : l'adresse de l'onglet n'est lisible qu'après un clic sur
    // l'icône ; storage : la clé d'API, en local. Aucun accès aux pages.
    permissions: ["activeTab", "storage"],
    host_permissions: [hostPermission(apiOrigin)],
    content_security_policy: { extension_pages: extensionCsp(apiOrigin) },
  };
  if (target === "firefox") {
    m.browser_specific_settings = {
      gecko: {
        id: GECKO_ID,
        strict_min_version: "140.0",
        // Le nom de domaine de l'onglet actif part au clic : rien d'autre.
        data_collection_permissions: { required: ["browsingActivity"] },
      },
    };
  } else {
    // Edge (Chromium) : aucune clé gecko.
    m.minimum_chrome_version = "120";
  }
  return m;
}
