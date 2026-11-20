import { beforeEach, describe, expect, it, vi } from "vitest";
import { initOptions } from "../src/options/controller.js";
import { fakeChrome, KEY, optionsDom } from "./helpers.js";

const $ = (id) => /** @type {any} */ (document.getElementById(id));

beforeEach(() => optionsDom());

describe("réglages", () => {
  it("traduit la page et indique l'absence de clé", async () => {
    await initOptions({ doc: document, chromeApi: fakeChrome({ stored: {}, lang: "es" }) });
    expect(document.documentElement.lang).toBe("es");
    expect(document.querySelector("h1").textContent).toBe("Ajustes de AttackScout");
    expect($("current").textContent).toBe("Ninguna clave guardada.");
    expect($("remove").hidden).toBe(true);
    const link = $("create-key");
    expect(link.hidden).toBe(false);
    expect(link.textContent).toBe("Crear una clave gratuita");
    expect(link.getAttribute("href")).toBe("https://attackscout.com/espace/cles?utm_source=extension&utm_medium=browser&utm_campaign=extension-cle");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("masque le lien de création quand une clé est enregistrée", async () => {
    await initOptions({ doc: document, chromeApi: fakeChrome(), siteOrigin: "https://site.test.invalid" });
    expect($("create-key").hidden).toBe(true);
    expect($("create-key").getAttribute("href")).toMatch(/^https:\/\/site\.test\.invalid\/espace\/cles\?/);
  });

  it("enregistre une clé valide sans jamais la réafficher", async () => {
    const chromeApi = fakeChrome({ stored: {} });
    await initOptions({ doc: document, chromeApi });
    $("key").value = `  ${KEY} `;
    $("key-form").dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.waitFor(() => expect($("status").textContent).toBe("Clé enregistrée."));
    expect(chromeApi.storage.local.data).toEqual({ apiKey: KEY });
    expect($("key").value).toBe("");
    await vi.waitFor(() => expect($("current").textContent).toBe("Clé enregistrée : as_test_01234567…"));
    expect($("status").getAttribute("role")).toBe("status");
    expect($("remove").hidden).toBe(false);
    expect(document.documentElement.outerHTML).not.toContain(KEY);
  });

  it("refuse ce qui n'est pas une clé", async () => {
    const chromeApi = fakeChrome({ stored: {} });
    const ctrl = await initOptions({ doc: document, chromeApi });
    $("key").value = "sk_live_123";
    await ctrl.save();
    expect($("status").textContent).toContain("Ce n'est pas une clé AttackScout");
    expect($("status").className).toBe("error");
    expect($("status").getAttribute("role")).toBe("alert");
    expect(chromeApi.storage.local.set).not.toHaveBeenCalled();
  });

  it("retire la clé", async () => {
    const chromeApi = fakeChrome();
    await initOptions({ doc: document, chromeApi });
    expect($("current").textContent).toBe("Clé enregistrée : as_test_01234567…");
    $("remove").click();
    await vi.waitFor(() => expect($("current").textContent).toBe("Aucune clé enregistrée."));
    expect($("status").textContent).toBe("Clé retirée.");
    expect(chromeApi.storage.local.data).toEqual({});
  });
});
