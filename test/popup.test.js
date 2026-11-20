import { beforeEach, describe, expect, it, vi } from "vitest";
import { initPopup } from "../src/popup/controller.js";
import { fakeChrome, jsonResponse, KEY, popupDom, RESULT } from "./helpers.js";

const app = () => /** @type {HTMLElement} */ (document.getElementById("app"));
const buttons = () => [...app().querySelectorAll("button")].map((b) => b.textContent);
const API = "https://api.test.invalid";
const SITE = "https://site.test.invalid";

function start(opts = {}, fetchImpl = vi.fn(async () => jsonResponse(RESULT, 201))) {
  const chromeApi = fakeChrome(opts);
  return { chromeApi, fetchImpl, ctrl: initPopup({ doc: document, chromeApi, fetchImpl, apiOrigin: API, siteOrigin: SITE }) };
}

beforeEach(() => popupDom());

describe("petite fenêtre", () => {
  it("n'appelle rien à l'ouverture : seul le bouton lance l'audit", async () => {
    const { fetchImpl, ctrl, chromeApi } = start();
    await ctrl;
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(chromeApi.tabs.query).toHaveBeenCalledWith({ active: true, currentWindow: true });
    expect(document.documentElement.lang).toBe("fr");
    expect(document.querySelector(".brand span").textContent).toBe("AttackScout");
    expect(app().textContent).toContain("www.exemple.fr");
    expect(app().textContent).toContain("Seul ce nom de domaine est envoyé");
    expect(buttons()).toEqual(["Lancer l'audit public"]);
  });

  it("lance l'audit au clic et affiche la note, les points et le lien complet", async () => {
    const { fetchImpl, ctrl } = start();
    await ctrl;
    app().querySelector("button").click();
    expect(app().querySelector(".running").textContent).toContain("Audit en cours");
    await vi.waitFor(() => expect(app().querySelector(".grade")).not.toBeNull());
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ domain: "www.exemple.fr" });
    const grade = app().querySelector(".grade");
    expect(grade.textContent).toBe("C");
    expect(grade.className).toBe("grade grade-C");
    expect(grade.getAttribute("aria-label")).toBe("Note C");
    expect(app().textContent).toContain("Points à corriger : 3");
    const points = [...app().querySelectorAll(".points li")].map((li) => li.textContent);
    expect(points).toEqual(["ÉlevéeE-mail : 2", "FaibleEn-têtes HTTP : 1", "1 déc. 2026Expiration du certificat TLS"]);
    const link = app().querySelector("a");
    expect(link.getAttribute("href")).toBe(`${SITE}/r/tok_abc123`);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(app().textContent).not.toContain("moins de 24 heures");
  });

  it("affiche une note partielle, le cache, l'absence de point et une fin de support", async () => {
    const result = {
      ...RESULT,
      grade: "",
      cached: true,
      findings: [],
      deadlines: [{ date: "2027-01-10T00:00:00Z", control: "A102", code: "eol", urgency: "plan", details: { label: "PHP", cycle: "8.1" } }],
    };
    const { ctrl } = start({ lang: "en" }, vi.fn(async () => jsonResponse(result)));
    await (await ctrl).run();
    const grade = app().querySelector(".grade");
    expect(grade.textContent).toBe("?");
    expect(grade.className).toBe("grade grade-partial");
    expect(app().textContent).toContain("Partial grade");
    expect(app().textContent).toContain("Result from the last 24 hours.");
    expect(app().textContent).toContain("No point to fix in the public audit.");
    expect(app().querySelector(".points li").textContent).toBe("Jan 10, 2027End of support: PHP 8.1");
    expect(app().querySelectorAll("h2")).toHaveLength(1);
  });

  it("affiche une échéance d'un autre contrôle avec son identifiant", async () => {
    const result = { ...RESULT, deadlines: [{ date: "2027-01-10T00:00:00Z", control: "A38", code: "x", urgency: "now" }] };
    const { ctrl } = start({ lang: "es" }, vi.fn(async () => jsonResponse(result)));
    await (await ctrl).run();
    expect(app().textContent).toContain("Vencimiento (control A38)");
  });

  it("n'affiche pas de rubrique d'échéances quand il n'y en a pas", async () => {
    const { deadlines, ...result } = RESULT;
    expect(deadlines).toHaveLength(2);
    const { ctrl } = start({}, vi.fn(async () => jsonResponse(result)));
    await (await ctrl).run();
    expect([...app().querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["Points principaux"]);
  });

  it("propose les réglages quand la clé manque", async () => {
    const { ctrl, fetchImpl, chromeApi } = start({ stored: {} });
    await (await ctrl).run();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(app().textContent).toContain("Ajoutez votre clé d'API");
    const link = app().querySelector("a");
    expect(link.getAttribute("href")).toBe(`${SITE}/espace/cles?utm_source=extension&utm_medium=browser&utm_campaign=extension-cle`);
    expect(link.textContent).toBe("Créer une clé gratuite");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    app().querySelector("button").click();
    expect(chromeApi.runtime.openOptionsPage).toHaveBeenCalledOnce();
  });

  it.each([
    ["chrome://newtab/", undefined],
    [undefined, []],
  ])("explique qu'une page sans domaine public ne s'audite pas (%s)", async (url, tabs) => {
    const { ctrl, chromeApi } = start({ url, tabs });
    await (await ctrl).run();
    expect(app().textContent).toBe("Cette page n'a pas de nom de domaine public à auditer.");
    expect(chromeApi.storage.local.get).not.toHaveBeenCalled();
  });

  it("explique une clé refusée et propose les réglages et un nouvel essai", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: { code: "api_key_revoked", message: "" } }, 401))
      .mockResolvedValueOnce(jsonResponse(RESULT));
    const { ctrl } = start({}, fetchImpl);
    await (await ctrl).run();
    expect(app().querySelector("[role=alert]").textContent).toContain("révoquée");
    expect(buttons()).toEqual(["Réessayer", "Ouvrir les réglages"]);
    app().querySelector("button").click();
    await vi.waitFor(() => expect(app().querySelector(".grade")).not.toBeNull());
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ error: { code: "scan_quota_exceeded" } }, { "Retry-After": "7200" }, "Quota d'audits du jour atteint. Réessayez dans 120 min."],
    [{ error: { code: "rate_limited" } }, {}, "Trop de demandes. Réessayez plus tard."],
    [{ error: { code: "domain_excluded" } }, { "Retry-After": "60" }, "Le titulaire de ce domaine a demandé à ne pas être audité."],
    [{ error: { code: "store_error" } }, {}, "Un incident est survenu de notre côté. Réessayez plus tard."],
  ])("explique l'erreur %j", async (body, headers, text) => {
    const { ctrl } = start({}, vi.fn(async () => jsonResponse(body, 429, headers)));
    await (await ctrl).run();
    expect(app().querySelector("[role=alert]").textContent).toBe(text);
    expect(buttons()).toEqual(["Réessayer"]);
  });

  it("garde la clé hors du DOM", async () => {
    const { ctrl } = start();
    await (await ctrl).run();
    expect(document.documentElement.outerHTML).not.toContain(KEY);
  });
});
