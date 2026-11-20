// Clé d'API AttackScout saisie par la personne (docs/dev/api-v1.md) : jamais
// livrée dans l'extension, gardée dans le stockage local du navigateur
// (chrome.storage.local, jamais synchronisé).

const KEY_PATTERN = /^as_(live|test)_[0-9a-f]{48}$/;
const STORAGE_KEY = "apiKey";

/** @param {string} key */
export function isValidKey(key) {
  return KEY_PATTERN.test(key);
}

/** Début affichable de la clé, comme le préfixe de la console : as_live_1a2b3c4d. */
export function keyPrefix(key) {
  return key.slice(0, 16);
}

/**
 * @typedef {{ get(k: string): Promise<Record<string, unknown>>, set(v: Record<string, unknown>): Promise<void>, remove(k: string): Promise<void> }} KeyStorage
 */

/** @param {KeyStorage} storage @returns {Promise<string | null>} */
export async function loadKey(storage) {
  const v = (await storage.get(STORAGE_KEY))[STORAGE_KEY];
  return typeof v === "string" && isValidKey(v) ? v : null;
}

/** @param {KeyStorage} storage @param {string} key */
export async function saveKey(storage, key) {
  await storage.set({ [STORAGE_KEY]: key });
}

/** @param {KeyStorage} storage */
export async function clearKey(storage) {
  await storage.remove(STORAGE_KEY);
}
