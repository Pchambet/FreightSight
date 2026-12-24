import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "@/components/ui/AppLink";
import { FileText } from "lucide-react";
import WithoutCharge from "@/features/report/WithoutCharge";
import Notice from "@/components/ui/Notice";
import { PageHeader, btnSecondary, td, tdRight, th, thRight } from "@/components/layout/AppShell";
import Breadcrumb from "@/components/shared/Breadcrumb";
import CollapsibleSection, { folds } from "@/components/shared/CollapsibleSection";
import ScrollRegion from "@/components/shared/ScrollRegion";
import Fees from "@/features/costs/Fees";
import AllocationPanel from "@/features/costs/AllocationPanel";
import UnitCostHighlight from "@/features/costs/UnitCostHighlight";
import UnallocatedWarnings from "@/features/costs/UnallocatedWarnings";
import RateForm from "@/features/purchase-orders/RateForm";
import OpenOnHash from "@/components/shared/OpenOnHash";
import { api } from "@/lib/api/client";
import { dateShort, decimalDisplay, money, pct, qty } from "@/lib/format";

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
  const [t, tl, tc, errorCode, ts, locale] = await Promise.all([
    getTranslations("purchaseOrder"),
    getTranslations("purchaseOrders"),
    getTranslations("common"),
    getTranslations("errors"),
    getTranslations("sheet"),
    getLocale(),
  ]);
  const measure = (v: string) => decimalDisplay(v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v, locale);
  const cur = report.base_currency;
  const revalidate = `/purchase-orders/${po.id}`;
  const boxes = [...new Map(report.lines.map((ln) => [ln.container_id, ln.container_number]))];
  // In front while it is missing or to be checked, since every figure waits for it; a detail once it is known.
  const rateMissing = po.currency !== cur && (po.fx_rate === null || po.rate_unconfirmed);
  const rateForm = <RateForm poId={po.id} currency={po.currency} base={cur} current={po.fx_rate} rateDate={po.fx_date} forDay={po.fx_date ?? po.order_date ?? null} source={po.fx_source ?? null} unconfirmed={po.rate_unconfirmed ?? false} needsDate={!po.fx_date && !po.order_date} canEdit={canEdit} />;

  return (
    <>
      {/* po.po_number is already the h1 right below — no need to repeat it in the breadcrumb. */}
      <Breadcrumb backHref="/purchase-orders" backLabel={t("breadcrumb")} />
      <PageHeader
        title={po.po_number}
        subtitle={
          <span className="flex flex-wrap gap-x-3">
            <span>{[po.supplier_name ?? t("noSupplier"), po.order_date ? t("ordered", { date: dateShort(po.order_date, locale) }) : null].filter(Boolean).join(", ")}</span>
            {boxes.length ? null : <span className="text-amber-800">{tl("notLoaded")}</span>}
            {boxes.map(([box, number]) => <Link key={box} href={`/container/${box}`} className="text-blue-700 hover:underline">{number}</Link>)}
          </span>
        }
        actions={report.lines.length > 0 ? <Link href={`/purchase-orders/${po.id}/report`} className={btnSecondary}><FileText className="w-4 h-4 mr-1.5" aria-hidden />{ts("actions.open")}</Link> : null}
      />

      {rateMissing ? <div className="mb-6 rounded-xl border border-amber-300 bg-white p-5">{rateForm}</div> : null}

      <UnallocatedWarnings report={report} />

      {/* `report.notes`: a rule applied to a cost that WAS allocated — kept apart from `warnings`,
          never carries an amount. See the container page for the same block. */}
      {((report as { notes?: ReportNote[] }).notes ?? []).map((n) => (
        <Notice key={n.cost_id} className="mb-6">{[errorCode.has(n.code) ? errorCode(n.code) : n.message, n.load_labels?.join(", ")].filter(Boolean).join(" ")}</Notice>
      ))}

      <div className="mb-8 space-y-6">
        <UnitCostHighlight report={report} />
        {/* Part of the order is in a box with no fee yet: the sums below are over the rest. */}
        {(report.containers_without_charge ?? 0) < boxes.length ? <WithoutCharge of={report} rateSaid={!!report.fob_missing_lines} /> : null}
        <Fees report={report} revalidate={revalidate} scope="PO" targetId={po.id} />
      </div>

      <div className={folds}>
        {po.currency !== cur && !rateMissing ? <CollapsibleSection id="taux" title={t("rate.title")}><div className="p-5">{rateForm}</div></CollapsibleSection> : null}
        <CollapsibleSection title={t("linesCard")}>
          <ScrollRegion label={t("linesCard")}>
            <table className="w-full text-base">
              <thead className="border-b border-slate-200"><tr><th className={th}>{t("th.sku")}</th><th className={thRight}>{t("th.quantity")}</th><th className={thRight}>{t("th.unitPrice")}</th><th className={thRight}>{t("th.weight")}</th><th className={thRight}>{t("th.volume")}</th><th className={thRight}>{t("th.duty")}</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {po.lines.map((l) => (
                  <tr key={l.id}>
                    <td className={td}>{l.description || l.sku || tc("empty")}{l.description && l.sku ? <span className="block text-sm text-slate-500">{l.sku}</span> : null}</td>
                    <td className={tdRight}>{qty(l.quantity, locale)}</td>
                    <td className={tdRight}>{money(l.unit_price, po.currency, locale)}</td>
                    {/* Every digit the API keeps, trailing zeros aside: 0,00012 kg shown as 0,0001 is a sixth of the freight basis gone. */}
                    <td className={tdRight}>{l.unit_weight_kg ? measure(l.unit_weight_kg) : tc("empty")}</td>
                    <td className={tdRight}>{l.unit_volume_cbm ? measure(l.unit_volume_cbm) : tc("empty")}</td>
                    <td className={tdRight}>{l.duty_rate ? pct(Number(l.duty_rate) * 100, locale, 1) : tc("empty")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollRegion>
        </CollapsibleSection>
        {report.costs.length && report.lines.length ? (
          <CollapsibleSection id="ventilation" title={t("sections.allocation")}>
            <AllocationPanel key={report.costs.map((c) => c.id).join(",")} poId={po.id} report={report} />
          </CollapsibleSection>
        ) : null}
        {/* An anchor to a folded section opens it on arrival. */}
        <OpenOnHash />
      </div>
    </>
  );
}
