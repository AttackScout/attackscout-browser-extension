// Faux navigateur pour les tests : chrome.i18n (vrais fichiers _locales),
// chrome.storage.local en mémoire, chrome.tabs, chrome.runtime. Aucun réseau.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const KEY = `as_test_${"0123456789abcdef".repeat(3)}`;

export function loadMessages(lang) {
  return JSON.parse(readFileSync(join(ROOT, "src", "_locales", lang, "messages.json"), "utf8"));
}

/** Même substitution que chrome.i18n.getMessage ; une clé absente fait échouer le test. */
export function fakeI18n(lang = "fr") {
  const messages = loadMessages(lang);
  return {
    getUILanguage: () => lang,
    getMessage(name, subs) {
      const m = messages[name];
      if (!m) throw new Error(`message absent : ${name}`);
      const list = subs === undefined ? [] : Array.isArray(subs) ? subs : [subs];
      return m.message.replace(/\$([A-Z_]+)\$/g, (_, ph) => {
        const content = m.placeholders?.[ph.toLowerCase()]?.content ?? "";
        return content.replace(/\$(\d)/g, (__, n) => list[Number(n) - 1] ?? "");
      });
    },
  };
}

export function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    get: vi.fn(async (k) => (k in data ? { [k]: data[k] } : {})),
    set: vi.fn(async (v) => void Object.assign(data, v)),
    remove: vi.fn(async (k) => void delete data[k]),
  };
}

export function fakeChrome({ lang = "fr", url = "https://www.exemple.fr/page?x=1", stored = { apiKey: KEY }, tabs } = {}) {
  return {
    i18n: fakeI18n(lang),
    storage: { local: fakeStorage(stored) },
    tabs: { query: vi.fn(async () => tabs ?? [{ url }]) },
    runtime: { openOptionsPage: vi.fn(async () => {}) },
  };
}

export function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}

export const RESULT = {
  id: "tok_abc123",
  domain: "exemple.fr",
  siteHost: "www.exemple.fr",
  createdAt: "2026-11-13T10:00:00Z",
  durationMs: 12000,
  grade: "C",
  gradingVersion: "1",
  unverifiable: 0,
  coverage: { verified: 40, total: 42 },
  fixesToA: [],
  findings: [
    { id: "A1", family: "email", status: "fail", severity: "high", code: "spf_missing" },
    { id: "A2", family: "email", status: "fail", severity: "medium", code: "dmarc_none" },
    { id: "A3", family: "email", status: "fail", severity: "critical", code: "x", superseded: true },
    { id: "A40", family: "http", status: "fail", severity: "low", code: "hsts_missing" },
    { id: "A18", family: "domain", status: "pass", code: "domain_expiry_ok" },
  ],
  deadlines: [
    { date: "2026-12-01T00:00:00Z", control: "A68", code: "cert_renewal_soon", urgency: "this_month" },
    { date: "2027-03-01T00:00:00Z", control: "A18", code: "domain_expiry_ok", urgency: "ok" },
  ],
};

/** Page livrée, sans son script ni sa feuille de style (happy-dom ne les charge pas). */
function page(name) {
  document.documentElement.innerHTML = readFileSync(join(ROOT, "src", name), "utf8").replace(/<script[^>]*><\/script>|<link[^>]*>/g, "");
}

export const popupDom = () => page("popup.html");
export const optionsDom = () => page("options.html");
