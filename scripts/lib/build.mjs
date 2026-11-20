// Construction des paquets : dist/firefox, dist/edge et leurs archives
// .zip, prêtes à déposer dans les boutiques (dépôt fait par une personne,
// jamais par ce script). Sans minification : le code relu est le code livré.

import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { zipSync } from "fflate";
import { renderPng, SIZES } from "./icons.mjs";
import { buildManifest } from "./manifest.mjs";

export const TARGETS = /** @type {const} */ (["firefox", "edge"]);
export const DEFAULT_API = "https://attackscout.com";
export const DEFAULT_SITE = "https://attackscout.com";
// Date fixe des fichiers de l'archive : deux constructions donnent le même .zip.
const ZIP_MTIME = new Date("2026-01-01T00:00:00Z");
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * Origine acceptée : https, ou http sur la machine locale (paquet de
 * développement). Renvoie l'origine sans barre finale.
 * @param {string} value
 */
export function checkOrigin(value) {
  let u;
  try {
    u = new URL(value);
  } catch {
    throw new Error(`adresse invalide : ${value}`);
  }
  const local = u.protocol === "http:" && (LOCAL_HOSTS.has(u.hostname) || u.hostname.endsWith(".localhost"));
  if (u.protocol !== "https:" && !local) throw new Error(`https obligatoire hors machine locale : ${value}`);
  if (u.pathname !== "/" || u.search || u.hash || u.username) throw new Error(`origine seule attendue : ${value}`);
  return u.origin;
}

/**
 * --api <origine> --site <origine> --out <dossier>
 * @param {string[]} argv
 */
export function parseArgs(argv) {
  const opts = { api: DEFAULT_API, site: DEFAULT_SITE, out: "dist" };
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].replace(/^--/, "");
    const value = argv[i + 1];
    if (!(name in opts) || value === undefined) throw new Error(`option inconnue ou sans valeur : ${argv[i]}`);
    opts[name] = value;
  }
  return { api: checkOrigin(opts.api), site: checkOrigin(opts.site), out: opts.out };
}

function listFiles(dir) {
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const p = join(dir, name);
      return statSync(p).isDirectory() ? listFiles(p) : [p];
    });
}

/** Archive .zip d'un dossier, chemins en « / », dates fixes. */
export function zipDirectory(dir) {
  /** @type {Record<string, [Uint8Array, { mtime: Date }]>} */
  const entries = {};
  for (const file of listFiles(dir)) {
    entries[relative(dir, file).split(sep).join("/")] = [readFileSync(file), { mtime: ZIP_MTIME }];
  }
  return zipSync(entries, { level: 9 });
}

/**
 * @param {{ root: string, out: string, api: string, site: string }} p
 * @returns {string[]} chemins des archives
 */
export function build({ root, out, api, site }) {
  const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  const outDir = resolve(root, out);
  rmSync(outDir, { recursive: true, force: true });
  const icons = SIZES.map((size) => /** @type {const} */ ([size, renderPng(size)]));
  const zips = [];
  for (const target of TARGETS) {
    const dir = join(outDir, target);
    mkdirSync(dir, { recursive: true });
    cpSync(join(root, "src"), dir, { recursive: true });
    writeFileSync(
      join(dir, "config.js"),
      readFileSync(join(root, "src", "config.js"), "utf8").replace(DEFAULT_API, api).replace(DEFAULT_SITE, site),
    );
    writeFileSync(join(dir, "manifest.json"), `${JSON.stringify(buildManifest(target, { version, apiOrigin: api }), null, 2)}\n`);
    mkdirSync(join(dir, "icons"));
    for (const [size, png] of icons) writeFileSync(join(dir, "icons", `icon-${size}.png`), png);
    const zip = join(outDir, `attackscout-${target}-${version}.zip`);
    writeFileSync(zip, zipDirectory(dir));
    zips.push(zip);
  }
  return zips;
}

/**
 * Point d'entrée : node scripts/build.mjs [--api …] [--site …] [--out …]
 * @param {string[]} argv
 * @param {string} root
 * @param {(line: string) => void} log
 */
export function main(argv, root, log) {
  const opts = parseArgs(argv);
  for (const zip of build({ root, ...opts })) log(relative(root, zip));
  if (opts.api !== DEFAULT_API) log(`paquet de développement : API ${opts.api}, à ne pas publier`);
}
