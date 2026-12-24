import { getLocale, getTranslations } from "next-intl/server";
import Notice from "@/components/ui/Notice";
import type { LandedCostReport } from "@/lib/api/client";
import { money } from "@/lib/format";

/**
 * The costs the engine could not place, one notice per reason and per set of lines rather than one per
 * cost: six invoices held by the same order with no rate are one thing to fix, and six identical
 * paragraphs buried it. Each notice lists the costs it holds, with their amounts.
 *
 * The amount of an unplaced cost is the whole invoice. When that invoice also covers lines the page
 * does not show (`shared`: a container's invoice read on one of its orders, a shipment's on one of
 * its containers), it is not the page's share, which nobody can compute yet: said once per notice.
 */
export default async function UnallocatedWarnings({ report }: { report: LandedCostReport }) {
  if (report.warnings.length === 0) return null;
  const [t, errorCode, costType, locale] = await Promise.all([getTranslations("unallocated"), getTranslations("errors"), getTranslations("domain.costType"), getLocale()]);
  const cur = report.base_currency;
  const costs = new Map(report.costs.map((c) => [c.id, c]));
  const groups = new Map<string, { code: string; message: string; labels: string[]; items: typeof report.warnings }>();
  for (const w of report.warnings) {
    // A missing exchange rate is already said by the page, with where to set it.
    if (w.code === "MISSING_FX_RATE" && report.fob_missing_lines) continue;
    const labels = w.load_labels ?? [];
    const key = `${w.code}|${labels.join(",")}`;
    const group = groups.get(key) ?? { code: w.code, message: w.message, labels, items: [] };
    group.items.push(w);
    groups.set(key, group);
  }

  return [...groups.values()].map((g) => {
    const listed = g.items.map((w) => {
      const c = costs.get(w.cost_id);
      const name = c && costType.has(c.cost_type) ? costType(c.cost_type) : (c?.cost_type ?? "");
      return `${name} ${money(w.amount_base, cur, locale)}`.trim();
    });
    const why = errorCode.has(g.code) ? errorCode(g.code) : g.message;
    return (
      <Notice key={`${g.code}|${g.labels.join(",")}`} warn className="mb-6">
        <span className="block">{[why, g.labels.join(", ")].filter(Boolean).join(" ")}</span>
        {t("held", { costs: listed.join(", ") })}{g.items.some((w) => w.shared) ? ` ${t("whole")}` : ""}
      </Notice>
    );
  });
}
