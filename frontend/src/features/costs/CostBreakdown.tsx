import { getLocale, getTranslations } from "next-intl/server";
import BreakdownBar from "@/components/charts/BreakdownBar";
import { COST_FAMILIES, familyTotal, foldFamilies, type CostFamily } from "@/components/charts/families";
import WithoutCharge from "@/features/report/WithoutCharge";
import type { LandedCostReport } from "@/lib/api/client";
import { money } from "@/lib/format";

/** From what was paid to the supplier to what the goods really cost, on a container and on an order. */
export default async function CostBreakdown({ report }: { report: LandedCostReport }) {
  const [t, tf, locale] = await Promise.all([getTranslations("costBreakdown"), getTranslations("costFamily"), getLocale()]);
  // The goods the charges were spread on (`charged_fob`): a container of the order with no charge is in
  // the FOB and in no landed figure, and dividing by the whole FOB read the coefficient low. The
  // coefficient is the API's, over the same goods.
  const basis = report.totals.charged_fob ?? report.totals.fob;
  const fob = Number(basis);
  const families = foldFamilies(report.by_cost_type);
  if (basis === null || !(fob > 0) || familyTotal(families) <= 0) return null;
  const coef = report.coefficient == null ? "—" : new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(report.coefficient));
  const familyLabels = Object.fromEntries(COST_FAMILIES.map((f) => [f, tf(f)])) as Record<CostFamily, string>;
  const estimated = report.totals.estimated ?? "0.00";

  return (
    <section aria-label={t("title")} className="rounded-xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
      <dl className="mb-5 flex flex-wrap items-end gap-x-12 gap-y-4">
        <div>
          <dt className="text-sm text-slate-600">{t("total")}</dt>
          <dd className="mt-1 text-3xl font-semibold figure-proportional">{money(report.totals.landed, report.base_currency, locale)}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">{t("coef")}</dt>
          <dd className="mt-1 text-3xl font-semibold figure-proportional">{coef}</dd>
        </div>
        {/* An estimate is not a cost paid: said while any stands in for an invoice. */}
        {Number(estimated) > 0 ? <div className="pb-1 text-sm text-violet-800">{t("estimated", { amount: money(estimated, report.base_currency, locale) })}</div> : null}
      </dl>
      <BreakdownBar fob={fob} families={families} currency={report.base_currency} locale={locale} fobLabel={t("fob")} familyLabels={familyLabels} />
      {/* The total is over the containers that carry a charge: the others are said, not left to be guessed. */}
      <WithoutCharge of={report} href={null} className="mt-5" />
    </section>
  );
}
