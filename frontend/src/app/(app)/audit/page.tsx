import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { getTranslations } from "next-intl/server";
import { Card, PageHeader } from "@/components/layout/AppShell";
import Breadcrumb from "@/components/shared/Breadcrumb";
import ActionFilter from "@/features/audit/ActionFilter";
import { AuditEntries } from "@/features/audit/AuditTrail";
import { api } from "@/lib/api/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("audit");
  return { title: t("title") };
}

/** Every action the API writes, grouped as a person looks for them: costs, invoices, files, boxes, ERP, links, months, company. */
const ACTIONS = [
  "cost.created", "cost.estimated", "cost.updated", "cost.superseded", "cost.closed", "cost.deleted",
  "cost.credited", "cost.credit_removed",
  "invoice.confirmed", "invoice.corrected", "invoice.typed", "invoice.rejected", "invoice.reopened",
  "import.committed", "import.undone",
  "container.loads_replaced", "container.tracking_event_added",
  "erp.landed_cost_pushed", "erp.push_forgotten", "erp.by_hand_entered",
  "purchase_order.updated",
  "container.shared", "purchase_order.shared", "audit.shared", "share.revoked",
  "period.closed", "period.reopened", "period.drift_acknowledged",
  "organization.updated", "organization.sample_data_deleted",
  "rate_card.created", "rate_card.updated", "rate_card.deleted",
];

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ entity_type?: string; entity_id?: string; action?: string; cursor?: string }> }) {
  const [sp, t, ts, actionLabel] = await Promise.all([searchParams, getTranslations("audit"), getTranslations("settings"), getTranslations("domain.auditAction")]);
  const query = { entity_type: sp.entity_type, entity_id: sp.entity_id, action: sp.action || undefined, cursor: sp.cursor, limit: 50 };
  const res = await api.GET("/api/v1/audit-log", { params: { query } });
  const entries = res.data?.entries ?? [];
  const next = res.data?.next_cursor ?? null;
  const link = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v) q.set(k, v);
    return `/audit${q.toString() ? `?${q}` : ""}`;
  };

  return (
    <>
      <Breadcrumb backHref="/settings" backLabel={ts("title")} />
      <PageHeader title={t("title")} actions={<ActionFilter value={sp.action ?? ""} keep={Object.fromEntries(Object.entries({ entity_type: sp.entity_type, entity_id: sp.entity_id }).filter((e): e is [string, string] => !!e[1]))} label={t("filterLabel")} options={[["", t("filterAll")], ...ACTIONS.map((a): [string, string] => [a, actionLabel(a.replaceAll(".", "_"))])]} />} />
      <Card>
        <AuditEntries entries={entries} labels={res.data?.labels ?? {}} />
        {next ? <div className="border-t border-slate-200"><Link href={link({ cursor: next })} className="block px-5 py-3.5 text-base font-medium text-blue-700 hover:bg-slate-50">{t("next")}</Link></div> : null}
      </Card>
    </>
  );
}
