import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/layout/AppShell";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import Breadcrumb from "@/components/shared/Breadcrumb";
import ScrollRegion from "@/components/shared/ScrollRegion";
import ContinueImport from "@/features/imports/ContinueImport";
import DeleteImportButton from "@/features/imports/DeleteImportButton";
import { deleteTarget } from "@/features/imports/deleteTarget";
import ImportDrop from "@/features/imports/ImportDrop";
import { importResultLine, rowsLeftOut } from "@/features/imports/importResult";
import ImportTemplates from "@/features/imports/ImportTemplates";
import { api, type ImportJobResponse } from "@/lib/api/client";
import { dateShort } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("imports");
  return { title: t("title") };
}

const th = "px-3 py-3 font-medium first:pl-5 last:pr-5";
const waits = (j: ImportJobResponse) => j.status !== "DONE";

export default async function ImportsPage() {
  const [jobsRes, kindsRes, org, t, locale] = await Promise.all([
    api.GET("/api/v1/imports"),
    api.GET("/api/v1/imports/kinds"),
    api.GET("/api/v1/organization"),
    getTranslations("imports"),
    getLocale(),
  ]);
  const all = jobsRes.data ?? [];
  const kinds = kindsRes.data ?? [];
  const base = org.data?.base_currency ?? "EUR";
  // What waits is on top, in the order the files build on each other: the price list lends its rates to
  // the orders written after it, costs land on the containers already there.
  const order = kinds.map((k) => k.kind);
  const jobs = [...all.filter(waits).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)), ...all.filter((j) => !waits(j))];
  return (
    <>
      <Breadcrumb backHref="/purchase-orders" backLabel={t("back")} />
      <PageHeader title={t("title")} />
      {jobsRes.error ? <ApiErrorNotice error={jobsRes.error} retryHref="/imports" /> : null}
      <div className="space-y-6">
        <ImportDrop />
        {jobs.length ? (
          <ScrollRegion label={t("history")} className="rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-base">
              <thead className="border-b border-slate-200 text-left text-sm text-slate-600">
                <tr>
                  <th scope="col" className={th}>{t("th.file")}</th>
                  <th scope="col" className={th}>{t("th.content")}</th>
                  <th scope="col" className={`${th} hidden sm:table-cell`}>{t("th.date")}</th>
                  <th scope="col" className={th}><span className="sr-only">{t("th.actions")}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs.map((j) => {
                  const target = deleteTarget(j);
                  // An ERP-synced job has no uploaded file: its synthetic name is not shown as one.
                  const file = j.source === "erp_sync" ? t("source.erp_sync") : (j.original_filename ?? "—");
                  const leftOut = waits(j) || j.undone_at ? 0 : rowsLeftOut(j.report);
                  return (
                    // The anchor a « file already imported » refusal and the audit's preparation lead to.
                    <tr key={j.id} id={`import-${j.id}`} className="h-14 scroll-mt-24 target:bg-amber-50">
                      <td className="max-w-72 py-2 pl-5 pr-3 font-medium text-slate-900 wrap-anywhere">{file}</td>
                      <td className="px-3 py-2">
                        {t(`kind.${j.kind}`)}
                        {waits(j) ? (
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="rounded bg-amber-100 px-2 py-0.5 text-sm font-medium text-amber-900">{t("waiting")}</span>
                            <ContinueImport id={j.id} file={file} />
                          </div>
                        ) : (
                          <p className="text-sm text-slate-600">
                            {j.undone_at ? t("undoneOn", { date: dateShort(j.undone_at, locale) }) : importResultLine(j, t, base, locale)}
                            {leftOut ? <span className="font-medium text-amber-800"> · {t("leftOut", { count: leftOut })}</span> : null}
                          </p>
                        )}
                      </td>
                      <td className="hidden whitespace-nowrap px-3 tabular-nums text-slate-600 sm:table-cell">{dateShort(j.committed_at ?? j.created_at, locale)}</td>
                      <td className="w-px pl-1 pr-3 text-right">{target ? <DeleteImportButton target={target} /> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollRegion>
        ) : null}
        {kinds.length ? <ImportTemplates kinds={kinds} /> : null}
      </div>
    </>
  );
}
