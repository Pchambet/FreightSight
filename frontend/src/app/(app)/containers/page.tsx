import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowDown, ArrowUp, LockKeyhole, Search } from "lucide-react";
import { PageHeader, btnPrimary } from "@/components/layout/AppShell";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import { ContainerStatus } from "@/components/shared/Badges";
import Estimated from "@/components/shared/Estimated";
import NewContainerForm from "@/features/containers/NewContainerForm";
import { periodTitle } from "@/features/periods/format";
import { FobMissingLine } from "@/features/report/FobMissing";
import { api, type ContainerSummary } from "@/lib/api/client";
import { demurrageRelevant } from "@/lib/domain";
import { moneyWhole, pct } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("containers");
  return { title: t("title") };
}

const isClosed = (c: ContainerSummary) => ["DELIVERED", "GATE_IN_EMPTY_RETURN"].includes(c.milestone);
/** What each view keeps. The first three are the page's tabs; the others are where the to-do list leads. */
const VIEWS = {
  all: () => true,
  active: (c: ContainerSummary) => !isClosed(c),
  closed: isClosed,
  exposed: (c: ContainerSummary) => !isClosed(c) && demurrageRelevant(c) && ["MEDIUM", "HIGH", "INCURRING"].includes(c.dnd_risk),
  estimated: (c: ContainerSummary) => Number(c.estimated_base) > 0,
  nocost: (c: ContainerSummary) => c.load_count > 0 && !c.cost_types_present?.length,
  // The same, once arrived: a box still at sea has no invoice to ask for.
  awaiting: (c: ContainerSummary) => VIEWS.nocost(c) && !!(c.discharged_at ?? c.ata),
};
type View = keyof typeof VIEWS;
const TABS: View[] = ["all", "active", "closed"];
const SORTS = ["container", "fob", "allocated"] as const;
type SortKey = (typeof SORTS)[number];
type Search = { view?: string; q?: string; sort?: string; dir?: string };

/** Same folding as the search API: case, accents, and the spaces and dashes typed inside a number. */
const fold = (v: string) => v.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[\s-]+/g, "");
/** When a box left: the latest thing known about it. */
const leftAt = (c: ContainerSummary) => c.empty_returned_at ?? c.gate_out_at ?? c.discharged_at ?? c.ata ?? c.eta ?? "";
/** What is still moving first, the nearest last free day on top; then what is delivered, the latest first. */
const ownOrder = (a: ContainerSummary, b: ContainerSummary) =>
  Number(isClosed(a)) - Number(isClosed(b)) || (isClosed(a) ? leftAt(b).localeCompare(leftAt(a)) : (a.last_free_day ?? "9999").localeCompare(b.last_free_day ?? "9999"));

export default async function ContainersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const [sp, t, tp, locale, list, org] = await Promise.all([searchParams, getTranslations("containers"), getTranslations("periods.container"), getLocale(), api.GET("/api/v1/containers"), api.GET("/api/v1/organization")]);
  const currency = org.data?.base_currency ?? "EUR";
  const containers = list.data ?? [];
  const view: View = sp.view && sp.view in VIEWS ? (sp.view as View) : "all";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const sort: SortKey | null = SORTS.find((k) => k === sp.sort) ?? null;
  const dir = sort && sp.dir === "desc" ? -1 : 1;
  const compare: Record<SortKey, (a: ContainerSummary, b: ContainerSummary) => number> = {
    container: (a, b) => dir * a.container_number.localeCompare(b.container_number),
    // A box whose goods have no known value sorts last in both directions.
    fob: (a, b) => Number(a.fob_base === null) - Number(b.fob_base === null) || dir * (Number(a.fob_base) - Number(b.fob_base)),
    allocated: (a, b) => dir * (Number(a.allocated_base) - Number(b.allocated_base)),
  };
  const matches = (c: ContainerSummary) => !q || [c.container_number, c.shipment_reference ?? "", ...(c.po_numbers ?? [])].some((v) => fold(v).includes(fold(q)));
  const rows = containers.filter((c) => VIEWS[view](c) && matches(c)).sort(sort ? compare[sort] : ownOrder);
  const moving = rows.filter((c) => !isClosed(c)).length;
  // In its own order, a list that holds both kinds says where one ends and the other begins.
  const grouped = sort === null && moving > 0 && moving < rows.length;
  // The whole state is in the address: a filtered list can be bookmarked, shared and reloaded.
  const href = (next: Partial<Search>) => {
    const state = { view: view === "all" ? undefined : view, q: q || undefined, sort: sort ?? undefined, dir: dir === -1 ? "desc" : undefined, ...next };
    const params = new URLSearchParams(Object.entries(state).filter((e): e is [string, string] => !!e[1]));
    return params.size ? `/containers?${params}` : "/containers";
  };
  const header = (key: SortKey, right = false) => {
    const on = sort === key;
    const Arrow = dir === 1 ? ArrowUp : ArrowDown;
    return (
      <th scope="col" aria-sort={on ? (dir === 1 ? "ascending" : "descending") : undefined} className={`px-3 py-3 font-medium first:pl-5 last:pr-5 ${key === "fob" ? "max-sm:hidden" : ""} ${right ? "text-right" : "text-left"}`}>
        <Link href={href({ sort: key, dir: on && dir === 1 ? "desc" : undefined })} className="inline-flex items-center gap-1 hover:text-slate-900">{t(`th.${key}`)}{on ? <Arrow className="h-3 w-3" aria-hidden /> : null}</Link>
      </th>
    );
  };

  return (
    <>
      <PageHeader title={t("title")} actions={<NewContainerForm />} />
      {list.error ? <ApiErrorNotice error={list.error} retryHref="/containers" /> : null}
      {!containers.length ? (
        list.error ? null : (
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-16 text-center">
            <p className="text-lg text-slate-700">{t("empty.title")}</p>
            <Link href="/start" className={`${btnPrimary} mt-5`}>{t("empty.start")}</Link>
          </div>
        )
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 px-3 py-2">
            <form method="get" role="search" className="flex min-w-48 flex-1 items-center gap-3 px-2">
              <Search className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
              <input name="q" defaultValue={q} placeholder={t("search")} aria-label={t("search")} className="w-full py-2 text-base outline-none placeholder:text-slate-500" />
              {view !== "all" ? <input type="hidden" name="view" value={view} /> : null}
            </form>
            <nav aria-label={t("views.label")} className="flex text-base">
              {[...TABS, ...(TABS.includes(view) ? [] : [view])].map((v) => (
                <Link key={v} href={href({ view: v === "all" ? undefined : v })} aria-current={v === view ? "true" : undefined} className={`rounded-md px-3 py-1.5 ${v === view ? "bg-slate-100 font-medium text-slate-900" : "text-slate-600 hover:text-slate-900"}`}>{t(`views.${v}`)}</Link>
              ))}
            </nav>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-base">
              <thead className="border-b border-slate-200 text-sm text-slate-600">
                <tr>
                  {header("container")}
                  <th scope="col" className="px-3 py-3 text-left font-medium max-sm:hidden">{t("th.status")}</th>
                  <th scope="col" className="hidden px-3 py-3 text-left font-medium lg:table-cell">{t("th.orders")}</th>
                  {header("fob", true)}
                  {header("allocated", true)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!rows.length ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-slate-600">{q ? t("views.noMatch", { q }) : t("views.emptyView")} <Link href="/containers" className="text-blue-700 hover:underline">{t("views.showAll")}</Link></td>
                  </tr>
                ) : rows.map((c, i) => (
                  <Fragment key={c.id}>
                    {grouped && (i === 0 || i === moving) ? <tr><th colSpan={5} scope="colgroup" className="bg-slate-50 px-5 py-2 text-left text-sm font-medium text-slate-600">{t(i === 0 ? "views.active" : "views.closed")}</th></tr> : null}
                    <tr className="h-13 hover:bg-slate-50">
                      <td className="whitespace-nowrap py-2 pl-5 pr-3">
                        <Link href={`/container/${c.id}`} className="font-medium text-slate-900 hover:text-blue-700">{c.container_number}</Link>
                        {c.closed_period ? <span title={tp("lock", { month: periodTitle(c.closed_period, locale) })} className="ml-1.5 inline-flex align-middle text-slate-400"><LockKeyhole className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">{tp("lock", { month: periodTitle(c.closed_period, locale) })}</span></span> : null}
                        <span className="block text-sm sm:hidden"><ContainerStatus container={c} /></span>
                      </td>
                      <td className="whitespace-nowrap px-3 max-sm:hidden"><ContainerStatus container={c} /></td>
                      <td className="hidden px-3 text-slate-600 lg:table-cell">{c.po_numbers?.join(", ") || "—"}</td>
                      <td className="whitespace-nowrap px-3 text-right tabular-nums text-slate-600 max-sm:hidden">{moneyWhole(c.fob_base, currency, locale)}{c.fob_missing ? <FobMissingLine href={`/container/${c.id}`} /> : null}</td>
                      <td className="whitespace-nowrap pl-3 pr-5 text-right tabular-nums">
                        {c.cost_types_present?.length ? <><Estimated when={Number(c.estimated_base) > 0} /><span className="font-medium">{moneyWhole(c.allocated_base, currency, locale)}</span><span className="ml-2 inline-block w-12 text-sm text-slate-600 max-sm:hidden">{Number(c.fob_base) > 0 ? pct((Number(c.allocated_base) / Number(c.fob_base)) * 100, locale, 0) : ""}</span></> : <span className="text-sm text-amber-800">{t("noInvoice")}</span>}
                      </td>
                    </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
