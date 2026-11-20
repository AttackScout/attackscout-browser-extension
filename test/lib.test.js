import { describe, expect, it, vi } from "vitest";
import { runPublicScan, TIMEOUT_MS } from "../src/lib/api.js";
import { el, show } from "../src/lib/dom.js";
import { domainFromUrl } from "../src/lib/domain.js";
import { formatDate, localize, minutes } from "../src/lib/i18n.js";
import { clearKey, isValidKey, keyPrefix, loadKey, saveKey } from "../src/lib/keys.js";
import { deadlineLabel, summarize } from "../src/lib/summary.js";
import { fakeI18n, fakeStorage, jsonResponse, KEY, RESULT } from "./helpers.js";

describe("domainFromUrl", () => {
  it.each([
    ["https://www.exemple.fr/page?q=secret#x", "www.exemple.fr"],
    ["http://Exemple.COM./", "exemple.com"],
    ["https://xn--bcher-kva.example.com/", "xn--bcher-kva.example.com"],
    ["https://www.exemple.example/", null],
    ["https://boutique.xn--bcher-kva.de/", "boutique.xn--bcher-kva.de"],
  ])("%s → %s", (url, want) => expect(domainFromUrl(url)).toBe(want));

  it.each([
    undefined,
    "",
    "pas une adresse",
    "chrome://extensions",
    "about:blank",
    "file:///C:/x.html",
    "moz-extension://abc/popup.html",
    "https://192.168.1.10/",
    "http://[::1]:8080/",
    "http://localhost:5173/",
    "http://intranet/",
    "https://app.localhost/",
    "https://nas.local/",
    "https://site.test/",
    "https://box.home.arpa/",
  ])("rien pour %s", (url) => expect(domainFromUrl(url)).toBeNull());
});

describe("clés", () => {
  it("reconnaît le format des clés", () => {
    expect(isValidKey(KEY)).toBe(true);
    expect(isValidKey(KEY.replace("as_test_", "as_live_"))).toBe(true);
    expect(isValidKey(KEY.toUpperCase())).toBe(false);
    expect(isValidKey(`${KEY}0`)).toBe(false);
    expect(isValidKey("as_prod_" + "0".repeat(48))).toBe(false);
    expect(keyPrefix(KEY)).toBe("as_test_01234567");
  });

  it("garde, relit et retire la clé en local", async () => {
    const s = fakeStorage();
    expect(await loadKey(s)).toBeNull();
    await saveKey(s, KEY);
    expect(s.data).toEqual({ apiKey: KEY });
    expect(await loadKey(s)).toBe(KEY);
    await clearKey(s);
    expect(s.data).toEqual({});
  });

  it("ignore une valeur stockée qui n'est pas une clé", async () => {
    expect(await loadKey(fakeStorage({ apiKey: "abc" }))).toBeNull();
    expect(await loadKey(fakeStorage({ apiKey: 42 }))).toBeNull();
  });
});

describe("runPublicScan", () => {
  const base = { domain: "exemple.fr", key: KEY, apiOrigin: "https://api.test.invalid" };

  it("envoie le seul nom de domaine, avec la clé dans l'en-tête", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(RESULT, 201));
    const res = await runPublicScan({ ...base, fetchImpl });
    expect(res).toEqual({ ok: true, result: RESULT });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.test.invalid/api/v1/public/scans");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(init.body)).toEqual({ domain: "exemple.fr" });
    expect(init.credentials).toBe("omit");
    expect(init.referrerPolicy).toBe("no-referrer");
  });

  it("refuse une réponse 200 qui n'est pas un résultat", async () => {
    expect(await runPublicScan({ ...base, fetchImpl: async () => jsonResponse({ id: 1 }) })).toEqual({ ok: false, code: "unexpected" });
    expect(await runPublicScan({ ...base, fetchImpl: async () => new Response("<html>", { status: 200 }) })).toEqual({ ok: false, code: "unexpected" });
  });

  it("rend le code d'erreur stable de l'API", async () => {
    const fetchImpl = async () => jsonResponse({ error: { code: "domain_excluded", message: "…" } }, 403);
    expect(await runPublicScan({ ...base, fetchImpl })).toEqual({ ok: false, code: "domain_excluded" });
  });

  it("rend le délai Retry-After d'un quota", async () => {
    const fetchImpl = async () => jsonResponse({ error: { code: "scan_quota_exceeded", message: "…" } }, 429, { "Retry-After": "3600" });
    expect(await runPublicScan({ ...base, fetchImpl })).toEqual({ ok: false, code: "scan_quota_exceeded", retryAfter: 3600 });
  });

  it("ignore un Retry-After illisible et une erreur sans corps", async () => {
    const fetchImpl = async () => new Response("Bad gateway", { status: 502, headers: { "Retry-After": "bientôt" } });
    expect(await runPublicScan({ ...base, fetchImpl })).toEqual({ ok: false, code: "unexpected" });
  });

  it("distingue panne réseau et délai dépassé", async () => {
    expect(await runPublicScan({ ...base, fetchImpl: async () => Promise.reject(new TypeError("Failed to fetch")) })).toEqual({
      ok: false,
      code: "network",
    });
    const hanging = (_url, init) =>
      new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    expect(await runPublicScan({ ...base, fetchImpl: hanging, timeoutMs: 5 })).toEqual({ ok: false, code: "timeout" });
    expect(TIMEOUT_MS).toBe(90_000);
  });
});

describe("summarize", () => {
  it("regroupe les échecs par famille, la plus grave d'abord, sans les constats remplacés", () => {
    const s = summarize(RESULT);
    expect(s.failed).toBe(3);
    expect(s.families).toEqual([
      { family: "email", count: 2, worst: "high" },
      { family: "http", count: 1, worst: "low" },
    ]);
    expect(s.deadlines).toEqual([{ date: "2026-12-01T00:00:00Z", control: "A68", urgency: "this_month", label: "cert" }]);
    expect(s).toMatchObject({ id: "tok_abc123", grade: "C", cached: false });
  });

  it("départage par nombre puis par nom, et limite le nombre de familles", () => {
    const f = (family, severity) => ({ id: "X", family, status: "fail", severity, code: "c" });
    const s = summarize(
      { id: "x", cached: true, findings: [f("web", "medium"), f("dns", "medium"), f("tls", "medium"), f("tls", "medium"), f("tech", "unknown")] },
      2,
    );
    expect(s.families).toEqual([
      { family: "tls", count: 2, worst: "medium" },
      { family: "dns", count: 1, worst: "medium" },
    ]);
    expect(s).toMatchObject({ grade: "", cached: true, deadlines: [] });
  });

  it("nomme les échéances", () => {
    expect(deadlineLabel({ control: "A18" })).toEqual({ label: "domain" });
    expect(deadlineLabel({ control: "A71" })).toEqual({ label: "cert100" });
    expect(deadlineLabel({ control: "A69" })).toEqual({ label: "cert" });
    expect(deadlineLabel({ control: "A102", details: { label: "PHP", cycle: "8.1" } })).toEqual({ label: "eol", name: "PHP 8.1" });
    expect(deadlineLabel({ control: "A102", details: { label: "WordPress" } })).toEqual({ label: "eol", name: "WordPress" });
    expect(deadlineLabel({ control: "A38", details: {} })).toEqual({ label: "other" });
  });
});

describe("i18n et DOM", () => {
  it("traduit les éléments marqués", () => {
    document.body.innerHTML = '<p data-i18n="popupRun">x</p><span>y</span>';
    localize(document, fakeI18n("es"));
    expect(document.body.textContent).toBe("Lanzar la auditoría públicay");
  });

  it("formate dates et délais", () => {
    expect(formatDate("2026-12-01T00:00:00Z", "fr")).toBe("1 déc. 2026");
    expect(minutes(30)).toBe("1");
    expect(minutes(61)).toBe("2");
  });

  it("construit sans innerHTML", () => {
    const n = el(document, "a", { className: "c", text: "<b>x</b>", attrs: { href: "#" } }, [el(document, "i")]);
    expect(n.outerHTML).toBe('<a class="c" href="#">&lt;b&gt;x&lt;/b&gt;<i></i></a>');
    const host = el(document, "div", {}, [el(document, "p")]);
    show(host, el(document, "span"));
    expect(host.innerHTML).toBe("<span></span>");
  });
});
