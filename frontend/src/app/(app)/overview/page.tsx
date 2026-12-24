import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import { onDarkButton } from "@/features/marketing/styles";
import Missing, { lack } from "@/features/overview/Missing";
import PriceBoard from "@/features/overview/PriceBoard";
import { priceRows } from "@/features/overview/rows";
import Todo, { todoLines } from "@/features/overview/Todo";
import { api } from "@/lib/api/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("overview");
  return { title: t("title") };
}

/** One question: what are my prices missing, and what should they be. */
export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const [sp, t, tt, locale, report, overview] = await Promise.all([
    searchParams,
    getTranslations("overview"),
    getTranslations("overview.todo"),
    getLocale(),
    api.GET("/api/v1/reports/skus", { params: { query: {} } }),
    api.GET("/api/v1/reports/overview", { params: { query: {} } }),
  ]);
  const title = <h1 className="sr-only">{t("title")}</h1>;
  if (report.error || !report.data || overview.error || !overview.data) return <>{title}<ApiErrorNotice error={report.error ?? overview.error} retryHref="/overview" /></>;

  const { skus, base_currency: currency, assumed_coefficient: coefficient, margin } = report.data;
  const rows = priceRows(skus, currency);
  const asked = rows.length && margin === null ? lack(rows, overview.data) : null;
  const lines = todoLines(overview.data, tt, locale, asked);
  // Goods on board and no article: their order lines carry no reference, and a margin needs one.
  const nameless = !skus.length && !!(await api.GET("/api/v1/containers")).data?.some((c) => c.po_numbers?.length);
  // Nothing to show nor to do: a new company starts with its first arrival, not with an empty table.
  if (!skus.length && !nameless && !lines.length && !sp.notice) redirect("/start");

  return (
    <>
      {title}
      {sp.notice === "org-changed" ? (
        <div role="status" className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-amber-950">{t("orgChanged.title")}</p>
            <p className="mt-0.5 text-amber-900">{t("orgChanged.body")}</p>
          </div>
          <Link href="/overview" className="shrink-0 font-medium text-amber-950 underline underline-offset-2 hover:no-underline">{t("orgChanged.dismiss")}</Link>
        </div>
      ) : null}
      {skus.length ? (
        <PriceBoard rows={rows} margin={margin} coefficient={coefficient} currency={currency} missing={asked ? <Missing what={asked} overview={overview.data} /> : null} todo={<Todo lines={lines} />} />
      ) : (
        <section className="grid justify-items-start gap-6 rounded-xl bg-navy-900 p-6 text-white sm:p-8">
          {nameless ? <p className="max-w-xl text-2xl leading-snug">{t("nameless")}</p> : null}
          <Todo lines={lines} />
          <Link href={nameless ? "/imports" : "/start"} className={onDarkButton}>{t(nameless ? "importOrders" : "first")}</Link>
        </section>
      )}
    </>
  );
}
