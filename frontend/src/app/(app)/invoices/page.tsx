import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/layout/AppShell";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import AutoRefresh from "@/features/invoices/AutoRefresh";
import UploadForm from "@/features/invoices/UploadForm";
import { api, type InvoiceSummary } from "@/lib/api/client";
import type { InvoiceStatus } from "@/lib/domain";
import { dateShort, money } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("invoices");
  return { title: t("title") };
}

/** Only what waits for somebody takes a colour. */
const STATUS_STYLE: Partial<Record<InvoiceStatus, string>> = {
  NEEDS_REVIEW: "rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-900",
  FAILED: "rounded bg-red-100 px-2 py-0.5 font-medium text-red-800",
};
const th = "px-3 py-3 font-medium first:pl-5 last:pr-5";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const [{ filter }, t, statusLabel, locale, res] = await Promise.all([searchParams, getTranslations("invoices"), getTranslations("domain.invoiceStatus"), getLocale(), api.GET("/api/v1/invoices", { params: { query: {} } })]);
  const all: InvoiceSummary[] = res.data ?? [];
  const waiting = all.filter((i) => i.status === "NEEDS_REVIEW");
  const onlyWaiting = filter === "review" && waiting.length > 0;
  // What waits for a decision is on top, whatever its date.
  const invoices = onlyWaiting ? waiting : [...waiting, ...all.filter((i) => i.status !== "NEEDS_REVIEW")];
  const reading = all.filter((i) => i.status === "UPLOADED" || i.status === "EXTRACTING").map((i) => i.id);

  return (
    <>
      {reading.length ? <AutoRefresh reading={reading.join()} /> : null}
      <PageHeader title={t("title")} />
      {res.error ? <ApiErrorNotice error={res.error} retryHref="/invoices" /> : null}
      <div id="depot" className="mb-6 scroll-mt-20"><UploadForm /></div>
      {invoices.length ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-base">
            <thead className="border-b border-slate-200 text-left text-sm text-slate-600">
              <tr>
                <th scope="col" className={th}>{t("th.vendor")}</th>
                <th scope="col" className={`${th} hidden sm:table-cell`}>{t("th.number")}</th>
                <th scope="col" className={`${th} hidden sm:table-cell`}>{t("th.date")}</th>
                <th scope="col" className={`${th} text-right`}>{t("th.total")}</th>
                <th scope="col" className={`${th} text-right`}>{t("th.status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((i) => (
                <tr key={i.id} className="h-14 hover:bg-slate-50">
                  <td className="max-w-64 truncate py-2 pl-5 pr-3"><Link href={`/invoices/${i.id}`} className="font-medium text-slate-900 hover:text-blue-700">{i.vendor ?? i.filename ?? "—"}</Link></td>
                  <td className="hidden px-3 text-slate-600 sm:table-cell">{i.invoice_number ?? "—"}</td>
                  <td className="hidden px-3 tabular-nums text-slate-600 sm:table-cell">{dateShort(i.invoice_date, locale)}</td>
                  <td className="whitespace-nowrap px-3 text-right tabular-nums">{i.total_amount && i.currency ? money(i.total_amount, i.currency, locale) : "—"}</td>
                  <td className="whitespace-nowrap pl-3 pr-5 text-right text-sm"><span className={STATUS_STYLE[i.status] ?? "text-slate-600"}>{statusLabel(i.status)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {onlyWaiting && all.length > waiting.length ? <Link href="/invoices" className="block border-t border-slate-100 py-3.5 text-center font-medium text-blue-700 hover:bg-slate-50">{t("all", { count: all.length })}</Link> : null}
        </div>
      ) : null}
    </>
  );
}
