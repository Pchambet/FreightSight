import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "@/components/ui/AppLink";
import { FileText, Info, LockKeyhole } from "lucide-react";
import { PageHeader, btnPrimary, btnSecondary } from "@/components/layout/AppShell";
import Breadcrumb from "@/components/shared/Breadcrumb";
import CollapsibleSection, { folds } from "@/components/shared/CollapsibleSection";
import { ContainerStatus } from "@/components/shared/Badges";
import AllocationPanel from "@/features/costs/AllocationPanel";
import CostBreakdown from "@/features/costs/CostBreakdown";
import UnallocatedWarnings from "@/features/costs/UnallocatedWarnings";
import FobMissing from "@/features/report/FobMissing";
import UnitCostHighlight from "@/features/costs/UnitCostHighlight";
import CostLedger from "@/features/costs/CostLedger";
import OpenOnHash from "@/components/shared/OpenOnHash";
import AddCostForm from "@/features/costs/AddCostForm";
import LoadsEditor from "@/features/containers/LoadsEditor";
import TrackingPanel from "@/features/containers/TrackingPanel";
import TimelinePanel from "@/features/containers/TimelinePanel";
import AuditTrail from "@/features/audit/AuditTrail";
import EstimatePanel from "@/features/estimates/EstimatePanel";
import LandedCostPush from "@/features/erp/LandedCostPush";
import { api, type EtaHistoryResponse, type LandedCostReport, type LoadResponse, type PurchaseOrderSummary, type Schemas, type TrackingEventResponse } from "@/lib/api/client";
import { demurrageRelevant } from "@/lib/domain";
import { periodTitle, signedMoney } from "@/features/periods/format";
import { dateShort, money } from "@/lib/format";

type Params = { params: Promise<{ id: string }> };

const API_ERROR = "api_error";

/** Read once for the page and its title. */
const load = cache(async (id: string): Promise<{ container: Schemas["ContainerDetail"]; report: LandedCostReport; loads: LoadResponse[]; pos: PurchaseOrderSummary[]; shipmentRef: string | null; events: TrackingEventResponse[]; etaHistory: EtaHistoryResponse[]; subscription: Schemas["TrackingSubscriptionResponse"] | null; erpConnected: boolean } | null> => {
  const c = await api.GET("/api/v1/containers/{container_id}", { params: { path: { container_id: id } } });
  if (c.response.status === 404 || c.response.status === 422) return null;
  if (c.error || !c.data) throw new Error(API_ERROR);
  const [r, l, p, s, ev, eh, sub, erp] = await Promise.all([
    api.GET("/api/v1/landed-costs/containers/{container_id}", { params: { path: { container_id: id } } }),
    api.GET("/api/v1/containers/{container_id}/loads", { params: { path: { container_id: id } } }),
    api.GET("/api/v1/purchase-orders"),
    c.data.shipment_id ? api.GET("/api/v1/shipments/{shipment_id}", { params: { path: { shipment_id: c.data.shipment_id } } }) : Promise.resolve(null),
    api.GET("/api/v1/containers/{container_id}/events", { params: { path: { container_id: id } } }),
    api.GET("/api/v1/containers/{container_id}/eta-history", { params: { path: { container_id: id } } }),
    api.GET("/api/v1/containers/{container_id}/tracking", { params: { path: { container_id: id } } }),
    api.GET("/api/v1/erp/connection"),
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
  const { container, report, loads, pos, shipmentRef, events, etaHistory, subscription, erpConnected } = data;
  const [t, errorCode, tp, ts, tm, locale] = await Promise.all([getTranslations("container"), getTranslations("errors"), getTranslations("periods.container"), getTranslations("sheet"), getTranslations("fobMissing"), getLocale()]);
  // The first order of this box that has no exchange rate: where the missing value is set.
  const unrated = report.lines.find((ln) => ln.fob_missing);
  const cur = report.base_currency;
  const revalidate = `/container/${container.id}`;

  return (
    <>
      {/* container.container_number is already the h1 right below — no need to repeat it. */}
      <Breadcrumb backHref="/containers" backLabel={t("breadcrumb")} />

      <PageHeader
        title={container.container_number}
        subtitle={
          <span className="flex items-center gap-3 flex-wrap">
            <ContainerStatus container={container} />
            {container.last_free_day && demurrageRelevant(container) ? <span>{t("lastFreeDay", { date: dateShort(container.last_free_day, locale) })}</span> : null}
            {shipmentRef ? <span>{shipmentRef}</span> : null}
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
      {report.notes?.length ? (
        <div className="rounded-md border border-slate-200 bg-slate-50 text-slate-700 text-sm px-4 py-3 space-y-1 mb-6">
          {(report.notes ?? []).map((n) => (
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

      <FobMissing lines={report.fob_missing_lines} href={unrated ? `/purchase-orders/${unrated.po_id}#taux` : "/purchase-orders"} className="mb-6" />

      <div className="mb-8 space-y-6">
        <UnitCostHighlight report={report} />
        <CostBreakdown report={report} />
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
            <a href="#ajouter-cout" className={btnSecondary}>{t("sections.addCost")}</a>
          </div>
        ) : null}
      </div>

      <div className={folds}>
        <CollapsibleSection id="ventilation" title={t("sections.allocation")}>
          <AllocationPanel key={report.costs.map((c) => c.id).join(",")} containerId={container.id} report={report} />
        </CollapsibleSection>
        <CollapsibleSection id="suivi" title={t("sections.tracking")}>
          <div className="p-5 space-y-6">
            <TrackingPanel container={container} subscription={subscription} />
            <TimelinePanel containerId={container.id} events={events} etaHistory={etaHistory} />
          </div>
        </CollapsibleSection>

        {loads.length ? (
          <CollapsibleSection id="chargements" title={t("sections.loads")}>
            <div className="p-5">
              <LoadsEditor containerId={container.id} loads={loads} purchaseOrders={pos} />
            </div>
          </CollapsibleSection>
        ) : null}

        <CollapsibleSection id="ajouter-cout" title={t("sections.addCost")}>
          <div className="p-5">
            <AddCostForm scope="CONTAINER" targetId={container.id} shipmentId={container.shipment_id} currency={cur} revalidate={revalidate} />
          </div>
        </CollapsibleSection>

        <CollapsibleSection id="estimations" title={t("sections.estimates")}>
          <div className="p-5"><EstimatePanel report={report} currency={cur} containerId={container.id} /></div>
        </CollapsibleSection>

        <CollapsibleSection id="journal" title={t("sections.ledger")}>
          <div className="p-5">
            <CostLedger report={report} currency={cur} revalidate={revalidate} />
          </div>
        </CollapsibleSection>
        {/* « #journal », « #chargements »: where a preparation item's fix is made, opened on arrival. */}
        <OpenOnHash />

        {erpConnected ? (
          <CollapsibleSection title={t("sections.erp")}>
            <div className="p-5">
              <LandedCostPush key={report.costs.map((c) => `${c.id}:${c.status ?? ""}:${c.amount_base ?? ""}`).join(",")} containerId={container.id} currency={cur} embedded />
            </div>
          </CollapsibleSection>
        ) : null}

        <CollapsibleSection title={t("sections.audit")}>
          <div className="p-5">
            <AuditTrail entityType="container" entityId={container.id} />
          </div>
        </CollapsibleSection>
      </div>
    </>
  );
}
