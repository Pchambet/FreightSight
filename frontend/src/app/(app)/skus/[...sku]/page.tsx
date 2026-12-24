import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/layout/AppShell";
import UnitCostTrend, { type TrendPoint } from "@/components/charts/UnitCostTrend";
import { COST_FAMILIES, type CostFamily } from "@/components/charts/families";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import Breadcrumb from "@/components/shared/Breadcrumb";
import CollapsibleSection, { folds } from "@/components/shared/CollapsibleSection";
import Panel from "@/components/ui/Panel";
import { OnePrice } from "@/features/overview/PriceBoard";
import { priceRows } from "@/features/overview/rows";
import CostShift from "@/features/skus/CostShift";
import FobMissing, { FobMissingLine } from "@/features/report/FobMissing";
import WithoutCharge, { WithoutChargeLine } from "@/features/report/WithoutCharge";
import ProductForm from "@/features/skus/ProductForm";
import { skuFromSegments, skuHref } from "@/features/skus/href";
import { api } from "@/lib/api/client";
import { dateShort, decimalDisplay, money, qty } from "@/lib/format";

type Params = { params: Promise<{ sku: string[] }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return { title: skuFromSegments((await params).sku) };
}

/** "0.045" (the stored fraction) → "4,5" (the percentage a person types), without a float in between. */
function fractionToPercent(raw: string | null | undefined, locale: string): string {
  if (raw === null || raw === undefined || raw === "") return "";
  const [int, frac = ""] = raw.split(".");
  const digits = `${int}${frac.padEnd(2, "0")}`;
  const cut = int.length + 2;
  const out = `${digits.slice(0, cut).replace(/^0+(?=\d)/, "")}.${digits.slice(cut)}`.replace(/\.?0*$/, "");
  return decimalDisplay(out === "" ? "0" : out, locale);
}

/** "24.9000" → "24.90", "17.5000" → "17.5" : the API's storage precision is not something to make a person read. */
function trimZeros(raw: string | null | undefined, keep: number): string | null {
  if (raw === null || raw === undefined || !raw.includes(".")) return raw ?? null;
  const [int, frac] = raw.split(".");
  const cut = frac.replace(/0+$/, "").padEnd(keep, "0");
  return cut ? `${int}.${cut}` : int;
}

/** "12/06" in French, "12 Jun" in English: two arrivals of the same month must not share a label. */
function dayMonth(isoDate: string, locale: string): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", locale === "fr" ? { day: "2-digit", month: "2-digit", timeZone: "UTC" } : { day: "2-digit", month: "short", timeZone: "UTC" }).format(new Date(isoDate));
}

export default async function SkuPage({ params }: Params) {
  const sku = skuFromSegments((await params).sku);
  const [t, tf, locale, detail, sheets] = await Promise.all([
    getTranslations("skus"),
    getTranslations("costFamily"),
    getLocale(),
    api.GET("/api/v1/reports/skus/detail", { params: { query: { sku } } }),
    api.GET("/api/v1/products", { params: { query: { q: sku, limit: 20 } } }),
  ]);
  if (detail.response.status === 404) notFound();
  if (detail.error || !detail.data) {
    return (
      <>
        <Breadcrumb backHref="/overview" backLabel={t("back")} />
        <PageHeader title={sku} />
        <ApiErrorNotice error={detail.error} retryHref={skuHref(sku)} />
      </>
    );
  }
  const { summary: s, arrivals, base_currency: currency } = detail.data;
  // `containers` reached the API a commit after this page: an API one deploy behind answers without it.
  const boxes = detail.data.containers ?? [];
  const sheet = sheets.data?.products.find((p) => p.sku === sku) ?? null;
  const familyLabels = Object.fromEntries(COST_FAMILIES.map((f) => [f, tf(f)])) as Record<CostFamily, string>;
  const ratio = (v: number) => new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

  // One point per CONTAINER, not per order line: a SKU on two lines of the same container (a
  // restock and a back-order) is one arrival. These are the API's own container figures — the two
  // last landed ones are exactly what `change_pct` compares.
  // A container whose value is unknown (an order with no exchange rate) has no unit cost to plot,
  // but it is still the last or the previous arrival: the comparison below does not skip it. One
  // with no charge at all has no landed cost either, and is no arrival to compare: the API's
  // `last_unit_landed` skips it, and so does this page.
  const arrived = boxes.filter((b) => b.arrived_on !== null && !b.without_charge);
  const dated = arrived.filter((b) => b.unit_landed !== null);
  const points: TrendPoint[] = dated.map((b) => ({
    key: b.container_id,
    label: dayMonth(b.arrived_on!, locale),
    title: `${b.container_number} · ${dateShort(b.arrived_on, locale)}`,
    fob: Number(b.unit_fob),
    landed: Number(b.unit_landed),
    estimated: b.arrival_is_estimate || Number(b.estimated) > 0,
    note: [t("trend.qty", { qty: qty(b.quantity, locale) }), b.arrival_is_estimate ? t("trend.eta") : null].filter(Boolean).join(" · "),
    href: `/container/${b.container_id}#couts-unitaires`,
  }));
  const landedOnes = arrived.filter((b) => !b.arrival_is_estimate);
  const [previous, last] = landedOnes.slice(-2);
  // Where the missing rate is set: the first order of this article that has none.
  const unrated = arrivals.find((a) => a.fob_missing);
  const rateHref = unrated ? `/purchase-orders/${unrated.po_id}#taux` : "/purchase-orders";

  return (
    <>
      <Breadcrumb backHref="/overview" backLabel={t("back")} />
      <PageHeader title={s.description || s.sku} subtitle={s.description ? s.sku : undefined} />

      <FobMissing lines={s.fob_missing_lines} href={rateHref} className="mb-6" />
      <WithoutCharge of={s} className="mb-6" />

      <div className="mb-6"><OnePrice row={priceRows([s], currency)[0]} currency={currency} /></div>

      {/* One arrival is a figure, already above; a curve starts with two. */}
      {points.length > 1 ? <div className="mb-6 grid items-start gap-6 xl:grid-cols-3">
        <Panel title={t("trend.title")} className="xl:col-span-2">
          <UnitCostTrend points={points} currency={currency} locale={locale} labels={{ landed: t("trend.landed"), fob: t("trend.fob"), approach: t("trend.approach"), estimated: t("estimated") }} />
        </Panel>
        {previous && last ? (
          <Panel title={t("shift.title")}>
            {previous.unit_fob === null || last.unit_fob === null ? <FobMissing lines={(previous.fob_missing_lines ?? 0) + (last.fob_missing_lines ?? 0)} href={rateHref} /> : <CostShift previous={previous} last={last} currency={currency} locale={locale} fobLabel={t("shift.fob")} familyLabels={familyLabels} totalLabel={t("shift.total")} />}
          </Panel>
        ) : null}
      </div> : null}

      <div className={folds}>
        <CollapsibleSection id="arrivages" title={t("arrivalsTable.title")} defaultOpen>
          <div className="overflow-x-auto">
            <table className="w-full text-base">
              <thead>
                <tr className="border-b border-slate-200 text-sm text-slate-600">
                  <th className="px-5 py-3 text-left font-medium">{t("arrivalsTable.arrived")}</th>
                  <th className="px-3 py-3 text-left font-medium">{t("arrivalsTable.container")}</th>
                  <th className="px-3 py-3 text-left font-medium">{t("arrivalsTable.order")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("th.quantity")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("th.unitFob")}</th>
                  <th className="px-3 py-3 text-right font-medium">{t("th.unitLanded")}</th>
                  <th className="px-5 py-3 text-right font-medium">{t("arrivalsTable.coef")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...arrivals].reverse().map((a) => (
                  <tr key={a.load_id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 whitespace-nowrap text-slate-600">
                      {a.arrived_on ? dateShort(a.arrived_on, locale) : "—"}
                      {a.arrival_is_estimate ? <span className="ml-1.5 text-xs text-slate-500">{t("trend.eta")}</span> : null}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap"><Link href={`/container/${a.container_id}`} className="text-slate-900 hover:text-blue-700">{a.container_number}</Link></td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <Link href={`/purchase-orders/${a.po_id}`} className="text-slate-900 hover:text-blue-700">{a.po_number}</Link>
                      {a.supplier_name ? <div className="text-xs text-slate-500 max-w-44 truncate">{a.supplier_name}</div> : null}
                      {a.fob_missing ? <FobMissingLine href={`/purchase-orders/${a.po_id}#taux`} /> : null}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-600">{qty(a.quantity, locale)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-600">{money(a.unit_fob, currency, locale)}</td>
                    <td className="px-3 py-3 text-right tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {Number(a.estimated) > 0 ? <span title={t("estimated")}>≈ <span className="sr-only">{t("estimated")}</span></span> : null}{money(a.unit_landed, currency, locale)}
                                            <WithoutChargeLine box={a} />
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-600">{a.fob !== null && a.landed !== null && Number(a.fob) > 0 ? ratio(Number(a.landed) / Number(a.fob)) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CollapsibleSection>
        <CollapsibleSection id="fiche" title={t("product.title")}>
          <div className="p-5">
            <ProductForm
              key={sheet?.updated_at ?? "new"}
              revalidate={skuHref(sku)}
              initial={{
                sku,
                description: sheet?.description ?? s.description ?? "",
                hs_code: sheet?.hs_code ?? "",
                duty_rate_pct: fractionToPercent(sheet?.duty_rate, locale),
                unit_weight_kg: decimalDisplay(trimZeros(sheet?.unit_weight_kg, 0), locale),
                unit_volume_cbm: decimalDisplay(trimZeros(sheet?.unit_volume_cbm, 0), locale),
              }}
            />
          </div>
        </CollapsibleSection>
      </div>
    </>
  );
}
