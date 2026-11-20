// Résumé d'un résultat d'audit (ScanResult de apps/api/openapi.yaml) pour la
// petite fenêtre : la note, les familles qui ont des points à corriger, les
// échéances proches et le lien vers le résultat complet.

export const SEVERITIES = ["blocking", "critical", "high", "medium", "low", "info"];
const URGENT = new Set(["now", "this_month", "plan"]);

/**
 * @typedef {{ family: string, count: number, worst: string }} FamilyPoint
 * @typedef {{ date: string, control: string, urgency: string, label: string, name?: string }} DeadlinePoint
 * @typedef {{ id: string, grade: string, cached: boolean, failed: number, families: FamilyPoint[], deadlines: DeadlinePoint[] }} Summary
 */

const rank = (severity) => {
  const i = SEVERITIES.indexOf(severity);
  return i === -1 ? SEVERITIES.length : i;
};

/**
 * Libellé d'une échéance, d'après son contrôle (apps/api/internal/scan) :
 * A18 expiration du domaine, A68 à A70 certificat, A71 passage à 100 jours,
 * fin de support d'un logiciel quand le détail porte son nom.
 * @returns {{ label: string, name?: string }}
 */
export function deadlineLabel(d) {
  const name = d.details?.label;
  if (name) return { label: "eol", name: d.details.cycle ? `${name} ${d.details.cycle}` : name };
  if (d.control === "A18") return { label: "domain" };
  if (d.control === "A71") return { label: "cert100" };
  if (["A68", "A69", "A70"].includes(d.control)) return { label: "cert" };
  return { label: "other" };
}

/**
 * @param {Record<string, any>} result
 * @param {number} [maxFamilies]
 * @returns {Summary}
 */
export function summarize(result, maxFamilies = 4) {
  const byFamily = new Map();
  let failed = 0;
  for (const f of result.findings) {
    if (f.status !== "fail" || f.superseded) continue;
    failed++;
    const cur = byFamily.get(f.family) ?? { family: f.family, count: 0, worst: "info" };
    cur.count++;
    if (rank(f.severity) < rank(cur.worst)) cur.worst = f.severity;
    byFamily.set(f.family, cur);
  }
  const families = [...byFamily.values()]
    .sort((a, b) => rank(a.worst) - rank(b.worst) || b.count - a.count || a.family.localeCompare(b.family))
    .slice(0, maxFamilies);
  const deadlines = (result.deadlines ?? [])
    .filter((d) => URGENT.has(d.urgency))
    .slice(0, 3)
    .map((d) => ({ date: d.date, control: d.control, urgency: d.urgency, ...deadlineLabel(d) }));
  return { id: result.id, grade: result.grade ?? "", cached: result.cached === true, failed, families, deadlines };
}
