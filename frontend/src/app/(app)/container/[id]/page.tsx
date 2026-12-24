import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "@/components/ui/AppLink";
import { FileText, LockKeyhole } from "lucide-react";
import Notice from "@/components/ui/Notice";
import { PageHeader, btnPrimary, btnSecondary } from "@/components/layout/AppShell";
import Breadcrumb from "@/components/shared/Breadcrumb";
import CollapsibleSection, { folds } from "@/components/shared/CollapsibleSection";
import { ContainerStatus } from "@/components/shared/Badges";
import AllocationPanel from "@/features/costs/AllocationPanel";
import UnallocatedWarnings from "@/features/costs/UnallocatedWarnings";
import FobMissing from "@/features/report/FobMissing";
import UnitCostHighlight from "@/features/costs/UnitCostHighlight";
import OpenOnHash from "@/components/shared/OpenOnHash";
import Fees from "@/features/costs/Fees";
import LoadsEditor from "@/features/containers/LoadsEditor";
import TrackingPanel from "@/features/containers/TrackingPanel";
import TimelinePanel from "@/features/containers/TimelinePanel";
import AuditTrail from "@/features/audit/AuditTrail";
import LandedCostPush from "@/features/erp/LandedCostPush";
import { api, type EtaHistoryResponse, type LandedCostReport, type LoadResponse, type PurchaseOrderSummary, type Schemas, type TrackingEventResponse } from "@/lib/api/client";
import { demurrageRelevant } from "@/lib/domain";
import { periodTitle, signedMoney } from "@/features/periods/format";
import { dateShort, money } from "@/lib/format";

type Params = { params: Promise<{ id: string }> };

const API_ERROR = "api_error";

/** Read once for the page and its title. */
const load = cache(async (id: string): Promise<{ container: Schemas["ContainerDetail"]; report: LandedCostReport; loads: LoadResponse[]; pos: PurchaseOrderSummary[]; shipmentRef: string | null; events: TrackingEventResponse[]; etaHistory: EtaHistoryResponse[]; subscription: Schemas["TrackingSubscriptionResponse"] | null; erpConnected: boolean; rates: Schemas["RateCardResponse"][] } | null> => {
  const c = await api.GET("/api/v1/containers/{container_id}", { params: { path: { container_id: id } } });
  if (c.response.status === 404 || c.response.status === 422) return null;
  if (c.error || !c.data) throw new Error(API_ERROR);
  const [r, l, p, s, ev, eh, sub, erp, cards] = await Promise.all([
    api.GET("/api/v1/landed-costs/containers/{container_id}", { params: { path: { container_id: id } } }),
    api.GET("/api/v1/containers/{container_id}/loads", { params: { path: { container_id: id } } }),
    api.GET("/api/v1/purchase-orders"),
    c.data.shipment_id ? api.GET("/api/v1/shipments/{shipment_id}", { params: { path: { shipment_id: c.data.shipment_id } } }) : Promise.resolve(null),
    api.GET("/api/v1/containers/{container_id}/events", { params: { path: { container_id: id } } }),
    api.GET("/api/v1/containers/{container_id}/eta-history", { params: { path: { container_id: id } } }),
    api.GET("/api/v1/containers/{container_id}/tracking", { params: { path: { container_id: id } } }),
    api.GET("/api/v1/erp/connection"),
    api.GET("/api/v1/organization/rate-cards"),
  ]);
  if (r.error || !r.data || l.error || !l.data) throw new Error(API_ERROR);
  return {
    container: c.data,
    report: r.data,
    loads: l.data,
    pos: p.data ?? [],
    shipmentRef: s?.data?.reference ?? null,
    events: ev.data ?? [],
    etaHistory: eh.data ?? [],
    subscription: sub.response.status === 200 ? (sub.data ?? null) : null,
    erpConnected: erp.response.status === 200,
    rates: cards.data ?? [],
  };
});

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const data = await load(id).catch(() => null);
  const t = await getTranslations("container");
  return { title: data ? data.container.container_number : t("fallbackTitle") };
}

export default async function ContainerPage({ params }: Params) {
  const { id: containerId } = await params;
  const data = await load(containerId);
  if (!data) notFound();
  const { container, report, loads, pos, shipmentRef, events, etaHistory, subscription, erpConnected, rates } = data;
  const [t, errorCode, tp, ts, tm, locale] = await Promise.all([getTranslations("container"), getTranslations("errors"), getTranslations("periods.container"), getTranslations("sheet"), getTranslations("fobMissing"), getLocale()]);
  // The first order of this box that has no exchange rate: where the missing value is set.
  const unrated = report.lines.find((ln) => ln.fob_missing);
  const cur = report.base_currency;
  const revalidate = `/container/${container.id}`;
  // A fee the company has a rate for, or the duty its tariff gives, that is not on this box yet. A day of
  // demurrage has a rate too, and is not a fee one expects.
  const filed = new Set(report.costs.map((c) => c.cost_type as string));
  const toEstimate = !filed.has("CUSTOMS_DUTY") || rates.some((r) => !["DEMURRAGE", "DETENTION"].includes(r.cost_type) && !filed.has(r.cost_type));

  return (
    <>
      {/* container.container_number is already the h1 right below — no need to repeat it. */}
      <Breadcrumb backHref="/containers" backLabel={t("breadcrumb")} />

      <PageHeader
        title={container.container_number}
        subtitle={
          <span className="flex items-center gap-3 flex-wrap">
            <ContainerStatus container={container} />
            {container.ata || container.eta ? <span>{t(container.ata ? "ata" : "eta", { date: dateShort(container.ata ?? container.eta, locale) })}</span> : null}
            {container.last_free_day && demurrageRelevant(container) ? <span>{t("lastFreeDay", { date: dateShort(container.last_free_day, locale) })}</span> : null}
            {shipmentRef ? <span>{shipmentRef}</span> : null}
            {[...new Map(report.lines.map((ln) => [ln.po_id, ln.po_number]))].map(([order, number]) => <Link key={order} href={`/purchase-orders/${order}`} className="text-blue-700 hover:underline">{number}</Link>)}
          </span>
        }
        actions={report.lines.length > 0 ? <Link href={`/container/${container.id}/report`} className={btnSecondary}><FileText className="w-4 h-4 mr-1.5" aria-hidden />{ts("actions.open")}</Link> : null}
      />

      {/* A closed month keeps this container's landed cost as it went to the books: say so, and say
          what has moved since, before anyone edits a cost without knowing. */}
      {container.closed_period ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-card px-5 py-3.5 mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm print:hidden">
          <LockKeyhole className="w-4 h-4 shrink-0 text-slate-500" aria-hidden />
          <span className="text-slate-700">
            {tp("frozen", { month: periodTitle(container.closed_period, locale, true), frozen: money(container.frozen_landed ?? "0", cur, locale) })}{" "}
            {/* No drift can be said while one of its orders has no exchange rate: today's figure is unknown. */}
            {container.drift === null || container.drift === undefined ? (report.fob_missing ? <span className="text-amber-800">{tm("line")}</span> : <span className="text-slate-500">{tp("noDrift")}</span>) : Number(container.drift) === 0 ? <span className="text-slate-500">{tp("noDrift")}</span> : <span className="font-medium text-amber-800">{tp("drift", { drift: signedMoney(container.drift, (v) => money(v, cur, locale)) })}</span>}
          </span>
          <Link href={`/periods/${container.closed_period}`} className="ml-auto text-blue-700 hover:underline">{tp("see")}</Link>
        </div>
      ) : null}

      <UnallocatedWarnings report={report} />

      {/* `report.notes`: a rule applied to a cost that WAS allocated (e.g. duty spread on customs
          value for lines with no tariff rate) — kept apart from `warnings` on purpose, since a note
          carries no amount and is never "non ventilé". */}
      {(report.notes ?? []).map((n) => (
        <Notice key={n.cost_id} className="mb-6">{[errorCode.has(n.code) ? errorCode(n.code) : n.message, n.load_labels?.join(", ")].filter(Boolean).join(" ")}</Notice>
      ))}

      <FobMissing lines={report.fob_missing_lines} orders={[...new Set(report.lines.filter((ln) => ln.fob_missing).map((ln) => ln.po_number))]} href={unrated ? `/purchase-orders/${unrated.po_id}#taux` : "/purchase-orders"} className="mb-6" />

      <div className="mb-8 space-y-6">
        <UnitCostHighlight report={report} />
        {/* What this box still lacks is asked for here, where its figures will be. */}
        {loads.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-lg font-medium">{t("whatIsInside")}</h2>
            <LoadsEditor containerId={container.id} loads={loads} purchaseOrders={pos} />
          </div>
        ) : report.costs.length === 0 ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mr-auto text-lg font-medium">{t("noFees")}</h2>
            <Link href="/invoices" className={btnPrimary}>{t("dropInvoice")}</Link>
          </div>
        ) : null}
        <Fees report={report} revalidate={revalidate} scope="CONTAINER" targetId={container.id} shipmentId={container.shipment_id} estimate={toEstimate && !container.closed_period && !["DELIVERED", "GATE_IN_EMPTY_RETURN"].includes(container.milestone)} />
      </div>

      <div className={folds}>
        <CollapsibleSection id="suivi" title={t("sections.tracking")}>
          <div className="space-y-5 p-5">
            <TrackingPanel container={container} subscription={subscription} />
            <TimelinePanel containerId={container.id} events={events} etaHistory={etaHistory} />
          </div>
        </CollapsibleSection>
        {loads.length ? (
          <CollapsibleSection id="chargements" title={t("sections.loads")}>
            <div className="p-5"><LoadsEditor containerId={container.id} loads={loads} purchaseOrders={pos} /></div>
          </CollapsibleSection>
        ) : null}
        {report.costs.length && report.lines.length ? (
          <CollapsibleSection id="ventilation" title={t("sections.allocation")}>
            <AllocationPanel key={report.costs.map((c) => c.id).join(",")} containerId={container.id} report={report} />
          </CollapsibleSection>
        ) : null}
        {erpConnected ? (
          <CollapsibleSection title={t("sections.erp")}>
            <div className="p-5">
              <LandedCostPush key={report.costs.map((c) => `${c.id}:${c.status ?? ""}:${c.amount_base ?? ""}`).join(",")} containerId={container.id} currency={cur} embedded />
            </div>
          </CollapsibleSection>
        ) : null}
        <CollapsibleSection title={t("sections.audit")}>
          <AuditTrail entityType="container" entityId={container.id} />
        </CollapsibleSection>
        {/* « #suivi », « #chargements »: where a preparation item's fix is made, opened on arrival. */}
        <OpenOnHash />
      </div>
    </>
  );
}
