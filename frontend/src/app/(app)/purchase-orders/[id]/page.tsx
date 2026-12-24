import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "@/components/ui/AppLink";
import { FileText, Info } from "lucide-react";
import { PageHeader, btnSecondary, td, tdRight, th, thRight } from "@/components/layout/AppShell";
import Breadcrumb from "@/components/shared/Breadcrumb";
import CollapsibleSection, { folds } from "@/components/shared/CollapsibleSection";
import ScrollRegion from "@/components/shared/ScrollRegion";
import AddCostForm from "@/features/costs/AddCostForm";
import AllocationPanel from "@/features/costs/AllocationPanel";
import CostBreakdown from "@/features/costs/CostBreakdown";
import UnitCostHighlight from "@/features/costs/UnitCostHighlight";
import UnallocatedWarnings from "@/features/costs/UnallocatedWarnings";
import EstimatePanel from "@/features/estimates/EstimatePanel";
import RateForm from "@/features/purchase-orders/RateForm";
import FobMissing from "@/features/report/FobMissing";
import CostLedger from "@/features/costs/CostLedger";
import OpenOnHash from "@/components/shared/OpenOnHash";
import { api } from "@/lib/api/client";
import { dateShort, decimalDisplay, pct, qty, rate } from "@/lib/format";

type Params = { params: Promise<{ id: string }> };

const API_ERROR = "api_error";

// `LandedCostReport.notes` — see the same type in the container page for why it is typed locally.
type ReportNote = { cost_id: string; code: string; message: string; load_ids: string[]; load_labels: string[] };

/** Read once for the page and its title. */
const load = cache(async (id: string) => {
  const po = await api.GET("/api/v1/purchase-orders/{po_id}", { params: { path: { po_id: id } } });
  if (po.response.status === 404 || po.response.status === 422) return null;
  if (po.error || !po.data) throw new Error(API_ERROR);
  const [rep, me] = await Promise.all([
    api.GET("/api/v1/landed-costs/purchase-orders/{po_id}", { params: { path: { po_id: id } } }),
    api.GET("/api/v1/me"),
  ]);
  if (rep.error || !rep.data) throw new Error(API_ERROR);
  return {
    po: po.data,
    report: rep.data,
    // Read-only members see the rate, not the form; the API refuses them either way.
    canEdit: me.data?.role !== "VIEWER",
  };
});

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const data = await load(id).catch(() => null);
  const t = await getTranslations("purchaseOrder");
  return { title: data ? data.po.po_number : t("fallbackTitle") };
}

export default async function PurchaseOrderPage({ params }: Params) {
  const { id } = await params;
  const data = await load(id);
  if (!data) notFound();
  const { po, report, canEdit } = data;
  const [t, tc, errorCode, ts, locale] = await Promise.all([
    getTranslations("purchaseOrder"),
    getTranslations("common"),
    getTranslations("errors"),
    getTranslations("sheet"),
    getLocale(),
  ]);
  const measure = (v: string) => decimalDisplay(v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v, locale);
  const cur = report.base_currency;
  const revalidate = `/purchase-orders/${po.id}`;

  return (
    <>
      {/* po.po_number is already the h1 right below — no need to repeat it in the breadcrumb. */}
      <Breadcrumb backHref="/purchase-orders" backLabel={t("breadcrumb")} />
      <PageHeader
        title={po.po_number}
        subtitle={<span>{po.supplier_name ?? t("noSupplier")} · {po.currency}{po.currency !== cur ? (po.fx_rate ? ` @ ${rate(po.fx_rate, locale)} ${cur}${po.rate_unconfirmed ? ` · ${t("rateUnconfirmed")}` : ""}` : ` · ${t("noRate", { currency: po.currency, base: cur })}`) : ""}{po.order_date ? ` · ${t("ordered", { date: dateShort(po.order_date, locale) })}` : ""}{po.incoterm ? ` · ${po.incoterm}` : ""}</span>}
        actions={report.lines.length > 0 ? <Link href={`/purchase-orders/${po.id}/report`} className={btnSecondary}><FileText className="w-4 h-4 mr-1.5" aria-hidden />{ts("actions.open")}</Link> : null}
      />

      {po.currency !== cur ? (
        <RateForm poId={po.id} currency={po.currency} base={cur} current={po.fx_rate} rateDate={po.fx_date} forDay={po.fx_date ?? po.order_date ?? null} source={po.fx_source ?? null} unconfirmed={po.rate_unconfirmed ?? false} needsDate={!po.fx_date && !po.order_date} canEdit={canEdit} />
      ) : null}

      <UnallocatedWarnings report={report} />

      {/* `report.notes`: a rule applied to a cost that WAS allocated — kept apart from `warnings`,
          never carries an amount. See the container page for the same block. */}
      {(report as { notes?: ReportNote[] }).notes?.length ? (
        <div className="rounded-md border border-slate-200 bg-slate-50 text-slate-700 text-sm px-4 py-3 space-y-1 mb-6">
          {((report as { notes?: ReportNote[] }).notes ?? []).map((n) => (
            <div key={n.cost_id} className="flex gap-2">
              <Info className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />
              <span>
                {errorCode.has(n.code) ? errorCode(n.code) : n.message}
                {n.load_labels?.length ? <span className="text-slate-500"> {n.load_labels.join(", ")}</span> : null}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      <FobMissing lines={report.fob_missing_lines} href="#taux" className="mb-6" />

      <div className="mb-8 space-y-6">
        <UnitCostHighlight report={report} />
        <CostBreakdown report={report} />
      </div>

      <div className={folds}>
        <CollapsibleSection id="ventilation" title={t("sections.allocation")}>
          <AllocationPanel key={report.costs.map((c) => c.id).join(",")} poId={po.id} report={report} />
        </CollapsibleSection>
        <CollapsibleSection title={t("linesCard")}>
          <ScrollRegion label={t("linesCard")}>
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="border-b border-slate-200"><tr><th className={th}>{t("th.lineNo")}</th><th className={th}>{t("th.sku")}</th><th className={thRight}>{t("th.quantity")}</th><th className={thRight}>{t("th.unitPrice")}</th><th className={thRight}>{t("th.weight")}</th><th className={thRight}>{t("th.volume")}</th><th className={thRight}>{t("th.duty")}</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {po.lines.map((l) => (
                  <tr key={l.id}>
                    <td className={td}>{l.line_no}</td>
                    <td className={td}><div>{l.sku ?? tc("empty")}</div><div className="text-xs text-slate-500">{l.description}</div></td>
                    <td className={tdRight}>{qty(l.quantity, locale)}</td>
                    <td className={tdRight}>{qty(l.unit_price, locale)}</td>
                    {/* Every digit the API keeps, trailing zeros aside: 0,00012 kg shown as 0,0001 is a sixth of the freight basis gone. */}
                    <td className={`${tdRight} text-slate-500`}>{l.unit_weight_kg ? measure(l.unit_weight_kg) : tc("empty")}</td>
                    <td className={`${tdRight} text-slate-500`}>{l.unit_volume_cbm ? measure(l.unit_volume_cbm) : tc("empty")}</td>
                    <td className={`${tdRight} text-slate-500`}>{l.duty_rate ? pct(Number(l.duty_rate) * 100, locale) : tc("empty")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollRegion>
        </CollapsibleSection>

        <CollapsibleSection title={t("addCostCard")}>
          <div className="p-5">
            <AddCostForm scope="PO" targetId={po.id} currency={cur} revalidate={revalidate} />
          </div>
        </CollapsibleSection>

        <CollapsibleSection id="estimations" title={t("sections.estimates")}>
          <div className="p-5"><EstimatePanel report={report} currency={cur} /></div>
        </CollapsibleSection>

        <CollapsibleSection id="journal" title={t("sections.ledger")}>
          <div className="p-5">
            <CostLedger report={report} currency={cur} revalidate={revalidate} />
          </div>
        </CollapsibleSection>
        {/* « #journal », « #chargements »: where a preparation item's fix is made, opened on arrival. */}
        <OpenOnHash />
      </div>
    </>
  );
}
