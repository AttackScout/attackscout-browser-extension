// Appel de l'API publique d'audit (POST /api/v1/public/scans, portée
// scans:write, docs/dev/openapi-apiv1.yaml). Un seul appel, au clic.

/** Délai au-delà duquel on abandonne : l'audit dure en général moins d'une minute. */
export const TIMEOUT_MS = 90_000;

/**
 * @typedef {{ ok: true, result: Record<string, any> }} ScanSuccess
 * @typedef {{ ok: false, code: string, retryAfter?: number }} ScanFailure
 */

/**
 * Lance l'audit public d'un domaine.
 * @param {{ domain: string, key: string, apiOrigin: string, fetchImpl: typeof fetch, timeoutMs?: number }} p
 * @returns {Promise<ScanSuccess | ScanFailure>}
 */
export async function runPublicScan({ domain, key, apiOrigin, fetchImpl, timeoutMs = TIMEOUT_MS }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetchImpl(`${apiOrigin}/api/v1/public/scans`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ domain }),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
  } catch {
    return { ok: false, code: controller.signal.aborted ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
  const body = await res.json().catch(() => null);
  if (res.ok) {
    if (body && typeof body.id === "string" && Array.isArray(body.findings)) return { ok: true, result: body };
    return { ok: false, code: "unexpected" };
  }
  const code = typeof body?.error?.code === "string" ? body.error.code : "unexpected";
  const retry = Number(res.headers.get("Retry-After"));
  return Number.isFinite(retry) && retry > 0 ? { ok: false, code, retryAfter: retry } : { ok: false, code };
}
