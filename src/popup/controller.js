// Petite fenêtre de l'extension. L'audit ne part que sur le clic du bouton :
// ouvrir la fenêtre ne fait aucun appel réseau (#102, étude 01 §3.2).

import { API_ORIGIN, SITE_ORIGIN } from "../config.js";
import { runPublicScan } from "../lib/api.js";
import { el, show } from "../lib/dom.js";
import { domainFromUrl } from "../lib/domain.js";
import { formatDate, localize, minutes } from "../lib/i18n.js";
import { loadKey } from "../lib/keys.js";
import { freeKeyUrl } from "../lib/links.js";
import { summarize } from "../lib/summary.js";

/** Codes d'erreur qui ont leur propre message ; les autres : error_unexpected. */
const KNOWN_ERRORS = new Set([
  "invalid_api_key",
  "api_key_revoked",
  "insufficient_scope",
  "domain_excluded",
  "invalid_domain",
  "domain_not_found",
  "rate_limited",
  "scan_quota_exceeded",
  "network",
  "timeout",
]);
/** Erreurs qui se corrigent dans les réglages (clé). */
const KEY_ERRORS = new Set(["invalid_api_key", "api_key_revoked", "insufficient_scope"]);
/** Erreurs de quota : avec Retry-After, le message donne le délai. */
const WAIT_ERRORS = new Set(["rate_limited", "scan_quota_exceeded"]);
const GRADES =new Set(["A", "B", "C", "D", "E", "F"]);

/**
 * @param {{ doc: Document, chromeApi: any, fetchImpl: typeof fetch, apiOrigin?: string, siteOrigin?: string }} deps
 */
export async function initPopup({ doc, chromeApi, fetchImpl, apiOrigin = API_ORIGIN, siteOrigin = SITE_ORIGIN }) {
  const i18n = chromeApi.i18n;
  const t = (name, subs) => i18n.getMessage(name, subs);
  const lang = i18n.getUILanguage();
  const app = /** @type {HTMLElement} */ (doc.getElementById("app"));
  localize(doc, i18n);
  doc.documentElement.lang = lang;

  const button = (text, onClick, className = "button") => {
    const b = el(doc, "button", { className, text, attrs: { type: "button" } });
    b.addEventListener("click", onClick);
    return b;
  };
  const openOptions = () => button(t("popupOpenOptions"), () => void chromeApi.runtime.openOptionsPage(), "button secondary");
  const external = (href, text, className) =>
    el(doc, "a", { className, text, attrs: { href, target: "_blank", rel: "noopener noreferrer" } });

  const [tab] = await chromeApi.tabs.query({ active: true, currentWindow: true });
  const domain = domainFromUrl(tab?.url);
  if (!domain) {
    show(app, el(doc, "p", { text: t("popupNoDomain") }));
    return { run: async () => {} };
  }
  const domainLine = () =>
    el(doc, "p", { className: "domain" }, [el(doc, "span", { className: "muted", text: `${t("popupDomainLabel")} ` }), el(doc, "strong", { text: domain })]);

  const key = await loadKey(chromeApi.storage.local);
  if (!key) {
    show(
      app,
      domainLine(),
      el(doc, "p", { text: t("popupNeedKey") }),
      el(doc, "div", { className: "actions" }, [openOptions(), external(freeKeyUrl(siteOrigin), t("popupCreateKey"), "link")]),
    );
    return { run: async () => {} };
  }

  const ready = () =>
    show(app, domainLine(), el(doc, "p", { className: "muted small", text: t("popupPrivacyNote") }), button(t("popupRun"), () => void run()));

  const renderError = (code, retryAfter) => {
    const name = KNOWN_ERRORS.has(code) ? `error_${code}` : "error_unexpected";
    const msg = retryAfter && WAIT_ERRORS.has(code) ? t(`${name}_wait`, [minutes(retryAfter)]) : t(name);
    const actions = [button(t("popupRetry"), () => void run())];
    if (KEY_ERRORS.has(code)) actions.push(openOptions());
    show(app, domainLine(), el(doc, "p", { className: "error", text: msg, attrs: { role: "alert" } }), el(doc, "div", { className: "actions" }, actions));
  };

  const renderResult = (result) => {
    const s = summarize(result);
    const known = GRADES.has(s.grade);
    const nodes = [
      el(doc, "div", { className: "headline" }, [
        el(doc, "span", {
          className: `grade grade-${known ? s.grade : "partial"}`,
          text: known ? s.grade : "?",
          attrs: { "aria-label": known ? t("popupGradeAria", [s.grade]) : t("popupPartial") },
        }),
        domainLine(),
      ]),
    ];
    if (!known) nodes.push(el(doc, "p", { className: "muted small", text: t("popupPartial") }));
    if (s.cached) nodes.push(el(doc, "p", { className: "muted small", text: t("popupCached") }));
    nodes.push(el(doc, "p", { text: s.failed ? t("popupFailedCount", [String(s.failed)]) : t("popupNoFailure") }));
    if (s.families.length) {
      nodes.push(
        el(doc, "h2", { text: t("popupMainPoints") }),
        el(
          doc,
          "ul",
          { className: "points" },
          s.families.map((f) =>
            el(doc, "li", {}, [
              el(doc, "span", { className: `sev sev-${f.worst}`, text: t(`severity_${f.worst}`) }),
              el(doc, "span", { text: t("popupFamilyCount", [t(`family_${f.family}`), String(f.count)]) }),
            ]),
          ),
        ),
      );
    }
    if (s.deadlines.length) {
      nodes.push(
        el(doc, "h2", { text: t("popupDeadlines") }),
        el(
          doc,
          "ul",
          { className: "points" },
          s.deadlines.map((d) =>
            el(doc, "li", {}, [
              el(doc, "span", { className: `urg urg-${d.urgency}`, text: formatDate(d.date, lang) }),
              el(doc, "span", { text: t(`deadline_${d.label}`, d.label === "eol" ? [d.name] : [d.control]) }),
            ]),
          ),
        ),
      );
    }
    nodes.push(external(`${siteOrigin}/r/${encodeURIComponent(s.id)}`, t("popupFullResult"), "button"));
    show(app, ...nodes);
  };

  async function run() {
    show(app, domainLine(), el(doc, "p", { className: "running", text: t("popupRunning"), attrs: { role: "status" } }));
    const res = await runPublicScan({ domain: /** @type {string} */ (domain), key: /** @type {string} */ (key), apiOrigin, fetchImpl });
    if (res.ok) renderResult(res.result);
    else renderError(res.code, res.retryAfter);
  }

  ready();
  return { run };
}
