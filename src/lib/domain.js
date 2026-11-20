// Nom de domaine de l'onglet actif. Seul ce nom quitte le navigateur, et
// seulement au clic : ni chemin, ni requête, ni historique.

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const LOCAL_SUFFIXES = [".localhost", ".local", ".internal", ".test", ".invalid", ".example", ".lan", ".home.arpa"];

/**
 * Nom de domaine public d'une adresse, ou null si la page n'en a pas
 * (page interne du navigateur, fichier local, adresse IP, nom local).
 * @param {string | undefined} url
 * @returns {string | null}
 */
export function domainFromUrl(url) {
  if (!url) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = parsed.hostname.replace(/\.$/, "").toLowerCase();
  if (host.startsWith("[") || IPV4.test(host)) return null;
  if (!host.includes(".") || host === "localhost") return null;
  if (LOCAL_SUFFIXES.some((s) => host.endsWith(s))) return null;
  return host;
}
