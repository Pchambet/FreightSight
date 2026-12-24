import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/layout/AppShell";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import Breadcrumb from "@/components/shared/Breadcrumb";
import Menu, { menuItem } from "@/components/ui/Menu";
import AuditPreparation from "@/features/report/AuditPreparation";
import AuditSheet from "@/features/report/AuditSheet";
import PeriodPicker from "@/features/report/PeriodPicker";
import PrintButton from "@/features/report/PrintButton";
import ShareDialog from "@/features/report/ShareDialog";
import { askedPeriod } from "@/features/report/auditPeriods";
import { api } from "@/lib/api/client";
import { dateShort } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("costAudit");
  return { title: t("title") };
}

/** The document of a period: chosen here, then sent, printed or taken away. The page is the document itself. */
export default async function CostAuditPage({ searchParams }: { searchParams: Promise<{ preset?: string; from?: string; to?: string }> }) {
  const [sp, t, tr, locale] = await Promise.all([searchParams, getTranslations("costAudit"), getTranslations("reports"), getLocale()]);
  const { preset, from = "", to = "" } = askedPeriod(sp, "lastQuarter");
  const [audit, org] = await Promise.all([api.GET("/api/v1/reports/audit", { params: { query: { period_from: from, period_to: to } } }), api.GET("/api/v1/organization")]);
  const back = <Breadcrumb backHref="/reports" backLabel={tr("title")} />;
  const picker = <PeriodPicker key={`${from}${to}`} path="/cost-audit" value={preset} from={from} to={to} />;
  if (audit.error || !audit.data) return <>{back}<PageHeader title={t("title")} actions={picker} /><ApiErrorNotice error={audit.error} retryHref={`/cost-audit?from=${from}&to=${to}`} /></>;

  return (
    <>
      {back}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        {picker}
        <div className="flex flex-wrap items-center gap-2">
          <Menu label={tr("exports")}>
            <PrintButton label={t("print")} className={menuItem} />
            <a href={`/api/exports/audit-findings?period_from=${from}&period_to=${to}&locale=${locale}`} className={menuItem}>{t("export")}</a>
          </Menu>
          <ShareDialog subject={{ kind: "audit", periodFrom: from, periodTo: to }} subjectLabel={t("shareLabel", { from: dateShort(from, locale), to: dateShort(to, locale) })} currency={audit.data.base_currency} estimatedOnly={false} />
        </div>
      </div>
      <AuditPreparation periodFrom={from} periodTo={to} />
      <AuditSheet
        audit={audit.data}
        locale={locale === "en" ? "en" : "fr"}
        header={{ issuer: org.data?.name ?? "", generatedAt: new Date().toISOString(), sampleData: org.data?.has_sample_data ?? false, linkContainers: true }}
      />
    </>
  );
}
