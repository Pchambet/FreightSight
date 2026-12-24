import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";
import { PageHeader, btnSecondary } from "@/components/layout/AppShell";
import { Money } from "@/components/shared/Money";
import { FobMissingLine } from "@/features/report/FobMissing";
import { api } from "@/lib/api/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("purchaseOrders");
  return { title: t("title") };
}

const fold = (v: string) => v.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[\s-]+/g, "");

export default async function PurchaseOrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; view?: string }> }) {
  const sp = await searchParams;
  const [p, o, t, tc] = await Promise.all([
    api.GET("/api/v1/purchase-orders"),
    api.GET("/api/v1/organization"),
    getTranslations("purchaseOrders"),
    getTranslations("common"),
  ]);
  const pos = p.data ?? [];
  const cur = o.data?.base_currency ?? "EUR";
  // Same work-list pattern as the containers board: the filter lives in the URL. The command
  // palette sends a supplier hit here as `?q=<supplier name>`.
  const q = (sp.q ?? "").trim().slice(0, 80);
  const view = sp.view === "unloaded" ? "unloaded" : "all";
  const unloaded = pos.filter((po) => po.container_numbers.length === 0);
  const needle = fold(q);
  const rows = (view === "unloaded" ? unloaded : pos).filter((po) => needle === "" || [po.po_number, po.supplier_name ?? "", ...po.container_numbers].some((v) => fold(v).includes(needle)));
  const href = (next: { view?: "all" | "unloaded" }) => {
    const params = new URLSearchParams();
    if ((next.view ?? view) === "unloaded") params.set("view", "unloaded");
    if (q) params.set("q", q);
    const qs = params.toString();
    return qs ? `/purchase-orders?${qs}` : "/purchase-orders";
  };
  return (
    <>
      <PageHeader title={t("title")} actions={<Link href="/imports/new" className={btnSecondary}>{t("importCta")}</Link>} />
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {pos.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 px-3 py-2">
            <form method="get" role="search" className="flex min-w-48 flex-1 items-center gap-3 px-2">
              <Search className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
              <input name="q" defaultValue={q} placeholder={t("views.search")} aria-label={t("views.search")} className="w-full py-2 text-base outline-none placeholder:text-slate-500" />
              {view === "unloaded" ? <input type="hidden" name="view" value="unloaded" /> : null}
            </form>
            {unloaded.length ? (
              <nav aria-label={t("views.label")} className="flex text-base">
                {(["all", "unloaded"] as const).map((v) => <Link key={v} href={href({ view: v })} aria-current={v === view ? "true" : undefined} className={`rounded-md px-3 py-1.5 ${v === view ? "bg-slate-100 font-medium text-slate-900" : "text-slate-600 hover:text-slate-900"}`}>{t(`views.${v}`)}</Link>)}
              </nav>
            ) : null}
          </div>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full text-base">
            <thead className="border-b border-slate-200 text-left text-sm text-slate-600">
              <tr>
                <th scope="col" className="py-3 pl-5 pr-3 font-medium">{t("th.po")}</th>
                <th scope="col" className="px-3 py-3 font-medium">{t("th.supplier")}</th>
                <th scope="col" className="hidden px-3 py-3 font-medium md:table-cell">{t("th.containers")}</th>
                <th scope="col" className="py-3 pl-3 pr-5 text-right font-medium">{t("th.fob")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pos.length === 0 ? (
                <tr><td colSpan={4} className="px-5 py-16 text-center text-slate-600">{t("empty")} <Link href="/imports/new" className="text-blue-700 hover:underline">{t("emptyLink")}</Link></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={4} className="px-5 py-12 text-center text-slate-600">{q ? t("views.noMatch", { q }) : t("views.emptyView")} <Link href="/purchase-orders" className="text-blue-700 hover:underline">{t("views.showAll")}</Link></td></tr>
              ) : rows.map((po) => (
                <tr key={po.id} className="h-14 hover:bg-slate-50">
                  <td className="whitespace-nowrap pl-5 pr-3"><Link href={`/purchase-orders/${po.id}`} className="font-medium text-slate-900 hover:text-blue-700">{po.po_number}</Link></td>
                  <td className="px-3 text-slate-600">{po.supplier_name ?? tc("empty")}</td>
                  <td className="hidden px-3 text-slate-600 md:table-cell">{po.container_numbers.join(", ") || <span className="text-sm text-amber-800">{t("notLoaded")}</span>}</td>
                  <td className="whitespace-nowrap pl-3 pr-5 text-right tabular-nums"><Money amount={po.fob_base} currency={cur} />{po.fob_base === null ? <FobMissingLine href={`/purchase-orders/${po.id}#taux`} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
