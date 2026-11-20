import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { afterAll, describe, expect, it, vi } from "vitest";
import { build, checkOrigin, DEFAULT_API, main, parseArgs, zipDirectory } from "../scripts/lib/build.mjs";
import { colorAt, crc32, renderPixels, renderPng, SIZES } from "../scripts/lib/icons.mjs";
import { buildManifest, extensionCsp, GECKO_ID, hostPermission } from "../scripts/lib/manifest.mjs";
import { fakeChrome, loadMessages, optionsDom, popupDom, ROOT } from "./helpers.js";

const LANGS = ["en", "fr", "es"];
const tmp = mkdtempSync(join(tmpdir(), "attackscout-ext-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function sourceFiles(dir = join(ROOT, "src")) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? sourceFiles(join(dir, d.name)) : [join(dir, d.name)]));
}

describe("textes FR, EN, ES", () => {
  const all = Object.fromEntries(LANGS.map((l) => [l, loadMessages(l)]));

  it("ont les mêmes clés et les mêmes paramètres", () => {
    for (const lang of LANGS) {
      expect(Object.keys(all[lang])).toEqual(Object.keys(all.en));
      for (const [name, m] of Object.entries(all[lang])) {
        expect(m.placeholders, `${lang}.${name}`).toEqual(all.en[name].placeholders);
        for (const ph of m.message.match(/\$[A-Z_]+\$/g) ?? []) expect(m.placeholders?.[ph.slice(1, -1).toLowerCase()], `${lang}.${name}`).toBeDefined();
      }
    }
  });

  it("respectent les longueurs des boutiques", () => {
    for (const lang of LANGS) {
      expect(all[lang].extName.message.length).toBeLessThanOrEqual(75);
      expect(all[lang].extShortName.message.length).toBeLessThanOrEqual(12);
      expect(all[lang].extDescription.message.length).toBeLessThanOrEqual(132);
    }
  });

  it("couvrent chaque texte cité par le code et les pages", () => {
    const code = sourceFiles()
      .filter((f) => /\.(js|html)$/.test(f))
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    const cited = [...code.matchAll(/(?:t\(|data-i18n=)["`]([A-Za-z_]+)["`]/g)].map((m) => m[1]);
    expect(cited.length).toBeGreaterThan(20);
    for (const name of cited) expect(all.en[name], name).toBeDefined();
  });
});

describe("pages et code livré", () => {
  it("n'ont ni script ni style en ligne, ni ressource extérieure, ni innerHTML", () => {
    for (const file of sourceFiles()) {
      const text = readFileSync(file, "utf8");
      if (file.endsWith(".html")) {
        expect(text).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
        expect(text).not.toMatch(/\sstyle=|\son[a-z]+=/i);
        expect(text).not.toMatch(/(src|href)="(https?:)?\/\//);
        for (const [, ref] of text.matchAll(/(?:src|href)="([^"]+)"/g)) {
          if (!ref.startsWith("icons/")) expect(existsSync(join(ROOT, "src", ref)), ref).toBe(true);
        }
      }
      if (file.endsWith(".js")) {
        expect(text).not.toMatch(/innerHTML|eval\(|new Function|document\.write/);
        expect(text).not.toMatch(/as_(live|test)_[0-9a-f]{48}/);
      }
    }
  });

  it("démarrent la fenêtre et les réglages depuis leurs points d'entrée", async () => {
    globalThis.chrome = fakeChrome({ url: "chrome://newtab/" });
    popupDom();
    await import("../src/popup.js");
    await vi.waitFor(() => expect(document.getElementById("app").textContent).toContain("pas de nom de domaine"));
    globalThis.chrome = fakeChrome({ stored: {} });
    optionsDom();
    await import("../src/options.js");
    await vi.waitFor(() => expect(document.getElementById("current").textContent).toBe("Aucune clé enregistrée."));
    delete globalThis.chrome;
  });

  it("transmet fetch au contrôleur de la fenêtre", async () => {
    vi.resetModules();
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 500 }));
    globalThis.chrome = fakeChrome();
    popupDom();
    await import("../src/popup.js");
    await vi.waitFor(() => expect(document.querySelector("#app button")).not.toBeNull());
    document.querySelector("#app button").click();
    await vi.waitFor(() => expect(document.querySelector("[role=alert]")).not.toBeNull());
    expect(spy).toHaveBeenCalledWith("https://attackscout.com/api/v1/public/scans", expect.objectContaining({ method: "POST" }));
    delete globalThis.chrome;
  });
});

describe("manifeste", () => {
  it("demande le minimum : activeTab, storage, et l'API seule", () => {
    for (const target of ["edge", "firefox"]) {
      const m = buildManifest(target, { version: "1.2.3", apiOrigin: DEFAULT_API });
      expect(m.manifest_version).toBe(3);
      expect(m.version).toBe("1.2.3");
      expect(m.permissions).toEqual(["activeTab", "storage"]);
      expect(m.host_permissions).toEqual(["https://attackscout.com/*"]);
      expect(m).not.toHaveProperty("background");
      expect(m).not.toHaveProperty("content_scripts");
      expect(m).not.toHaveProperty("optional_permissions");
      expect(m.content_security_policy.extension_pages).toBe(extensionCsp(DEFAULT_API));
    }
    const ff = buildManifest("firefox", { version: "1", apiOrigin: DEFAULT_API });
    expect(ff.browser_specific_settings.gecko).toEqual({
      id: GECKO_ID,
      strict_min_version: "140.0",
      data_collection_permissions: { required: ["browsingActivity"] },
    });
    const edge = buildManifest("edge", { version: "1", apiOrigin: DEFAULT_API });
    expect(edge.minimum_chrome_version).toBe("120");
    expect(edge).not.toHaveProperty("browser_specific_settings");
    expect(ff).not.toHaveProperty("minimum_chrome_version");
  });

  it("verrouille la CSP et le motif d'accès", () => {
    expect(extensionCsp("http://localhost:8080")).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src http://localhost:8080; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
    expect(hostPermission("http://localhost:8080")).toBe("http://localhost/*");
  });
});

describe("icônes", () => {
  it("dessine le logo sur un carré arrondi", () => {
    expect(colorAt(-2, -4)).toBeNull(); // coin arrondi
    expect(colorAt(18, 20)).toEqual([0xff, 0xff, 0xff]);
    expect(colorAt(18, 22)).toEqual([0x14, 0x21, 0x2b]);
    expect(colorAt(20, 4)).toEqual([0xe8, 0xa3, 0x3d]);
    const px = renderPixels(16);
    expect(px[3]).toBeLessThan(255); // coin adouci
    expect(px[(8 * 16 + 8) * 4 + 3]).toBe(255);
  });

  it("encode un PNG valide", () => {
    expect(crc32(Buffer.from("IEND"))).toBe(0xae426082);
    for (const size of SIZES) {
      const png = renderPng(size);
      expect(png.subarray(1, 4).toString()).toBe("PNG");
      expect(png.readUInt32BE(16)).toBe(size);
      expect(png.subarray(-8, -4).toString()).toBe("IEND");
    }
  });
});

describe("construction", () => {
  it("vérifie les origines et les options", () => {
    expect(checkOrigin("https://attackscout.com/")).toBe("https://attackscout.com");
    expect(checkOrigin("http://localhost:8080")).toBe("http://localhost:8080");
    expect(checkOrigin("http://api.attackscout.localhost")).toBe("http://api.attackscout.localhost");
    expect(() => checkOrigin("http://attackscout.com")).toThrow(/https obligatoire/);
    expect(() => checkOrigin("https://attackscout.com/v1")).toThrow(/origine seule/);
    expect(() => checkOrigin("nimporte")).toThrow(/adresse invalide/);
    expect(parseArgs([])).toEqual({ api: DEFAULT_API, site: "https://attackscout.com", out: "dist" });
    expect(parseArgs(["--api", "http://127.0.0.1:8080", "--out", "x"])).toMatchObject({ api: "http://127.0.0.1:8080", out: "x" });
    expect(() => parseArgs(["--clé", "x"])).toThrow(/option inconnue/);
    expect(() => parseArgs(["--api"])).toThrow(/sans valeur/);
  });

  it("produit deux paquets complets et reproductibles", () => {
    const out = join(tmp, "dist");
    const zips = build({ root: ROOT, out, api: DEFAULT_API, site: "https://attackscout.com" });
    const version = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
    expect(zips).toEqual([join(out, `attackscout-firefox-${version}.zip`), join(out, `attackscout-edge-${version}.zip`)]);
    for (const zip of zips) {
      const files = unzipSync(readFileSync(zip));
      const names = Object.keys(files);
      for (const f of ["manifest.json", "popup.html", "popup.js", "options.html", "options.js", "styles.css", "config.js", "lib/api.js", "_locales/fr/messages.json", "_locales/es/messages.json", "icons/icon-128.png"]) {
        expect(names).toContain(f);
      }
      expect(names.some((n) => n.includes("test") || n.includes("\\"))).toBe(false);
      const manifest = JSON.parse(Buffer.from(files["manifest.json"]).toString());
      expect(manifest.version).toBe(version);
      expect(Buffer.from(files["config.js"]).toString()).toBe(readFileSync(join(ROOT, "src", "config.js"), "utf8"));
    }
    expect(existsSync(join(out, "chrome"))).toBe(false);
    expect(Buffer.from(zipDirectory(join(out, "firefox"))).equals(readFileSync(zips[0]))).toBe(true);
  });

  it("construit un paquet de développement vers une API locale", () => {
    const log = vi.fn();
    main(["--api", "http://localhost:8080", "--site", "http://localhost:5173", "--out", join(tmp, "dev")], ROOT, log);
    const config = readFileSync(join(tmp, "dev", "firefox", "config.js"), "utf8");
    expect(config).toContain('"http://localhost:8080"');
    expect(config).toContain('"http://localhost:5173"');
    const manifest = JSON.parse(readFileSync(join(tmp, "dev", "firefox", "manifest.json"), "utf8"));
    expect(manifest.host_permissions).toEqual(["http://localhost/*"]);
    expect(log).toHaveBeenCalledTimes(3);
    expect(log.mock.calls[2][0]).toMatch(/à ne pas publier/);
    main(["--out", join(tmp, "prod")], ROOT, log);
    expect(log).toHaveBeenCalledTimes(5);
  });
});
