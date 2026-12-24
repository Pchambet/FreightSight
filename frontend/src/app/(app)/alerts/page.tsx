import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { getLocale, getTranslations } from "next-intl/server";
import { Bell } from "lucide-react";
import { Card, PageHeader } from "@/components/layout/AppShell";
import { MarkAllReadButton, MarkReadButton } from "@/features/alerts/AlertActions";
import { alertText } from "@/features/alerts/text";
import { api, type Schemas } from "@/lib/api/client";
import { dateTimeShort } from "@/lib/format";

type Alert = Schemas["AlertResponse"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("alerts");
  return { title: t("title") };
}

const DOT: Record<Alert["severity"], string> = { info: "bg-slate-400", warning: "bg-amber-500", critical: "bg-red-600" };

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const [{ all }, t, severity, risk, locale] = await Promise.all([
    searchParams,
    getTranslations("alerts"),
    getTranslations("domain.alertSeverity"),
    getTranslations("domain.risk"),
    getLocale(),
  ]);
  const text = (a: Alert) => alertText(a, t as never, (code) => (risk.has(code) ? risk(code as never) : code), locale);
  const unreadOnly = all !== "1";
  const res = await api.GET("/api/v1/alerts", { params: { query: unreadOnly ? { unread: true } : {} } });
  const alerts: Alert[] = res.data ?? [];
  const unread = alerts.filter((a) => !a.read_at).length;

  // The API has no "superseded" flag, but every alert about the same container and
  // kind is a fresh read of the same underlying risk — the older one is grouped here client-side so
  // it stops reading as a second, unrelated problem (two unread DND_RISK alerts for one
  // container, an "older" one already overtaken by a newer one for the same container and kind).
  const supersededIds = new Set<string>();
  const byContainerKind = new Map<string, Alert[]>();
  for (const a of alerts) {
    if (!a.container_id) continue;
    const key = `${a.container_id}:${a.kind}`;
    const group = byContainerKind.get(key) ?? [];
    group.push(a);
    byContainerKind.set(key, group);
  }
  for (const group of byContainerKind.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((x, y) => y.created_at.localeCompare(x.created_at));
    for (const a of sorted.slice(1)) supersededIds.add(a.id);
  }

  return (
    <>
      <PageHeader
        title={t("title")}
       
        actions={
          <div className="flex items-center gap-3">
            <Link href={unreadOnly ? "/alerts?all=1" : "/alerts"} className="text-sm text-blue-600 hover:underline">{unreadOnly ? t("showAll") : t("unreadOnly")}</Link>
            {unread > 0 ? <MarkAllReadButton /> : null}
          </div>
        }
      />
      <Card>
        {alerts.length === 0 ? (
          <div className="px-5 py-14 text-center text-slate-500">
            <Bell className="w-10 h-10 mx-auto mb-3 text-slate-300" />
            <p className="text-sm text-slate-600">{t("empty")}</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {alerts.map((a) => {
              const superseded = supersededIds.has(a.id);
              return (
                <li key={a.id} className={`flex items-start gap-4 px-5 py-4 ${a.read_at || superseded ? "opacity-60" : ""}`}>
                  <span className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[a.severity]}`}><span className="sr-only">{severity(a.severity)}</span></span>
                  <div className="min-w-0 flex-1 text-base">
                    {a.container_id ? <Link href={`/container/${a.container_id}#suivi`} className="font-medium text-slate-900 hover:text-blue-700">{text(a).title}</Link> : <p className="font-medium text-slate-900">{text(a).title}</p>}
                    <p className="text-slate-600">{text(a).body}</p>
                    <p className="mt-1 text-sm tabular-nums text-slate-500">{dateTimeShort(a.created_at, locale)}{superseded ? `, ${t("superseded")}` : ""}</p>
                  </div>
                  {!a.read_at ? <MarkReadButton alertId={a.id} /> : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
