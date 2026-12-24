import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import CollapsibleSection, { folds } from "@/components/shared/CollapsibleSection";
import Link from "@/components/ui/AppLink";
import SettingsForm from "@/features/settings/SettingsForm";
import RateCards from "@/features/settings/RateCards";
import ServiceStatus from "@/features/settings/ServiceStatus";
import ErpConnection from "@/features/erp/ErpConnection";
import { api } from "@/lib/api/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

export default async function SettingsPage() {
  const [{ data, error }, cards, erp, runs, service, t] = await Promise.all([
    api.GET("/api/v1/organization"),
    api.GET("/api/v1/organization/rate-cards"),
    api.GET("/api/v1/erp/connection"),
    api.GET("/api/v1/erp/sync-runs", { params: { query: { limit: 10 } } }),
    api.GET("/api/v1/service-status"),
    getTranslations("settings"),
  ]);
  if (error || !data) throw new Error("api_error");
  const goes = (href: string, name: string) => <Link href={href} className="flex items-center justify-between px-5 py-4 text-base font-medium text-slate-900 hover:bg-slate-50">{name}<ChevronRight className="h-4 w-4 text-slate-500" aria-hidden /></Link>;

  return (
    <>
      <PageHeader title={t("title")} />
      <div className={folds}>
        <CollapsibleSection id="organization" title={t("sections.organization")}>
          <div className="p-5"><SettingsForm org={data} /></div>
        </CollapsibleSection>
        <CollapsibleSection id="rate-cards" title={t("sections.rateCards")}>
          <RateCards cards={cards.data ?? []} currency={data.base_currency} />
        </CollapsibleSection>
        <CollapsibleSection id="erp" title={t("sections.erp")}>
          <div className="p-5"><ErpConnection connection={erp.response.status === 200 ? (erp.data ?? null) : null} runs={runs.data ?? []} /></div>
        </CollapsibleSection>
        {goes("/imports", t("sections.imports"))}
        {goes("/audit", t("sections.audit"))}
        {service.data ? (
          <CollapsibleSection id="service" title={t("sections.service")}>
            <ServiceStatus checks={service.data.checks} />
          </CollapsibleSection>
        ) : null}
      </div>
    </>
  );
}
