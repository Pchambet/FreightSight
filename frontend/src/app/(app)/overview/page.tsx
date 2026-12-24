import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, ArrowRight, ChevronDown, FileText, FileWarning, Hourglass, PackageOpen, Receipt } from "lucide-react";
import { PageHeader, btnPrimary, btnSecondary } from "@/components/layout/AppShell";
import BreakdownBar from "@/components/charts/BreakdownBar";
import StackedColumns, { type StackedColumn } from "@/components/charts/StackedColumns";
import { COST_FAMILIES, foldFamilies, type CostFamily } from "@/components/charts/families";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import Panel from "@/components/ui/Panel";
import StatTile, { type Delta } from "@/components/ui/StatTile";
import Margins from "@/features/overview/Margins";
import RankBars, { type RankRow } from "@/features/overview/RankBars";
import FobMissing from "@/features/report/FobMissing";
import WithoutCharge, { heldParams, heldRate, leftOutText } from "@/features/report/WithoutCharge";
import { WINDOWS, monthLabel, monthTitle, windows, type WindowMonths } from "@/features/overview/period";
import { api } from "@/lib/api/client";
import { dateShort, money, pct } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("overview");
  return { title: t("title") };
}

const num = (v: string | number | null | undefined) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ months?: string; notice?: string }> }) {
  const [sp, t, tf, tm, tw, locale] = await Promise.all([searchParams, getTranslations("overview"), getTranslations("costFamily"), getTranslations("fobMissing"), getTranslations("withoutCharge"), getLocale()]);
  const months: WindowMonths = (WINDOWS as readonly number[]).includes(Number(sp.months)) ? (Number(sp.months) as WindowMonths) : 6;
  const { current } = windows(months);
  const cur = { period_from: current.from, period_to: current.to };

  // One read, one run of the engine: the overview carries the monthly and per-supplier buckets, the
  // heaviest SKUs and the containers at risk, each tested on the API side against its detailed report.
  const overview = await api.GET("/api/v1/reports/overview", { params: { query: cur } });
  if (overview.error || !overview.data) {
    return (
      <>
        <PageHeader title={t("title")} />
        <ApiErrorNotice error={overview.error} retryHref={`/overview?months=${months}`} />
      </>
    );
  }

  const o = overview.data;
  const currency = o.base_currency;
  // The headline figures come from the API's own overview (same numbers as the detailed reports, by
  // test); only what it does not carry — the charges, per month and per family — is read from the
  // landed-cost report of the same dates.
  // Null while a line of the period has no exchange rate (`fob_missing_lines`): shown as a dash and
  // said in words, never read as 0. The charges are set against `charged_fob`, the goods of the
  // containers that carry any: one with none is in the FOB and in no landed figure.
  const fob = o.current.fob === null ? null : num(o.current.fob);
  const chargedFob = o.current.charged_fob === null ? null : num(o.current.charged_fob);
  const bare = o.current.containers_without_charge;
  const leftOut = leftOutText(tw, o.current);
  const estimated = num(o.current.estimated);
  const fees = Object.entries(o.by_cost_type ?? {}).reduce((sum, [type, amount]) => (type === "IMPORT_VAT" ? sum : sum + num(amount as string)), 0);
  const coef = o.current.coefficient !== null ? num(o.current.coefficient) : null;
  const coefBefore = o.previous.coefficient !== null ? num(o.previous.coefficient) : null;
  const unvalued = o.current.fob_missing_lines ?? 0;
  // Where a missing rate is entered: the order itself when there is one, never the whole list.
  const unrated = o.current.orders_without_fx_rate ?? [];
  const rateHref = unrated.length === 1 ? `/purchase-orders/${unrated[0].id}#taux` : "/purchase-orders";
  const hasData = (fob ?? 0) > 0 || fees > 0 || unvalued > 0;

  const familyLabels = Object.fromEntries(COST_FAMILIES.map((f) => [f, tf(f)])) as Record<CostFamily, string>;
  const ratio = (v: number) => new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  const ratioOf = (coefficient: string | null) => (coefficient === null ? "—" : ratio(num(coefficient)));
  const signed = (v: number, digits = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(v))}`;
  const versus = t("versus", { months });
  // A "before" only compares if it was a period of activity too: against the first weeks of a
  // history, every figure would read "+2 500 %" — true, and useless.
  const comparable = o.previous.containers >= Math.max(2, Math.ceil(o.current.containers / 3));
  /** Relative change, or nothing when there is no "before" to compare with. */
  const change = (now: number, then: number, upIsGood: boolean | null): Delta | null => {
    if (!comparable || then <= 0) return null;
    const p = ((now - then) / then) * 100;
    const direction = Math.abs(p) < 0.05 ? "flat" : p > 0 ? "up" : "down";
    return { text: `${signed(p)} %`, direction, good: upIsGood === null ? null : direction === "up" ? upIsGood : !upIsGood, versus };
  };

  // One column per calendar month of the window, arrivals or not: a month without a container is a
  // fact of the period, not a hole to close up.
  const bucket = new Map((o.by_month ?? []).map((b) => [b.key, b]));
  const yearTurns = new Set(current.months.map((k) => k.slice(0, 4))).size > 1;
  const columns: StackedColumn[] = current.months.map((key) => {
    const b = bucket.get(key);
    return {
      key,
      label: monthLabel(key, locale, yearTurns),
      title: monthTitle(key, locale),
      families: foldFamilies(b?.by_cost_type as Record<string, string> | undefined),
      note: b ? t("monthNote", { loads: b.load_count, coef: ratioOf(b.coefficient) }) : t("monthEmpty"),
      href: `/reports?group_by=cost_type&from=${key}-01&to=${key}-${String(new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0)).getUTCDate()).padStart(2, "0")}`,
    };
  });
  const coefSpark = current.months.flatMap((k) => bucket.get(k)?.coefficient ?? []).map(num);
  const undated = bucket.get("unknown");

  // A supplier whose goods have no known value, or none charged yet, cannot be ranked: it comes last,
  // with a dash and why.
  const suppliers: RankRow[] = (o.by_supplier ?? [])
    .filter((b) => b.fob === null || num(b.fob) > 0)
    .map((b) => ({
      key: b.key,
      label: b.key === "unknown" ? t("unknownSupplier") : b.label,
      value: b.coefficient === null ? 0 : (num(b.allocated) / num(b.charged_fob)) * 100,
      display: ratioOf(b.coefficient),
      sub: b.charged_fob === null && b.fob_missing ? tm("line") : b.charged_fob === null ? (leftOutText(tw, b) ?? undefined) : t("supplierSub", { fees: money(b.allocated, currency, locale), fob: money(b.charged_fob, currency, locale) }),
      href: `/reports?group_by=supplier&from=${current.from}&to=${current.to}`,
    }))
    .sort((x, y) => y.value - x.value)
    .slice(0, 6);

  // What needs a human today, most urgent first. Independent of the period shown.
  const atRisk = [...(o.at_risk ?? [])].sort((x, y) => (x.last_free_day ?? "9999").localeCompare(y.last_free_day ?? "9999"));
  // A held box is named with the order whose rate releases it, and the action is that rate.
  const heldBoxes = o.todo.held_containers ?? [];
  const heldOrders = o.todo.held_orders ?? [];
  const heldParamsTodo = { containers: heldBoxes.join(", "), ...heldParams(heldOrders.map((h) => h.po_number)) };
  const heldHref = heldOrders.length === 1 ? `/purchase-orders/${heldOrders[0].id}#taux` : heldBoxes.length === 1 ? `/containers?view=all&q=${encodeURIComponent(heldBoxes[0])}` : "/containers?view=all";
  const todoRows: { key: string; icon: "review" | "failed" | "estimates" | "uncosted" | "held" | "unloaded"; count: number; href: string; params?: Record<string, string | number>; action?: string }[] = [
    { key: "review", icon: "review" as const, count: o.todo.invoices_to_review, href: "/invoices" },
    { key: "failed", icon: "failed" as const, count: o.todo.invoices_failed, href: "/invoices" },
    { key: "estimates", icon: "estimates" as const, count: o.todo.estimates_awaiting_invoice, href: "/reports/variance" },
    // A box whose charges are on file but held is not one "with no cost": its invoice must not be asked for again.
    { key: "uncosted", icon: "uncosted" as const, count: o.todo.containers_without_cost - (o.todo.containers_held ?? 0), href: "/containers?view=nocost" },
    { key: "held", icon: "held" as const, count: o.todo.containers_held ?? 0, href: heldHref, params: heldParamsTodo, action: heldOrders.length === 1 ? "heldRateAction" : undefined },
    { key: "unloaded", icon: "unloaded" as const, count: o.todo.containers_without_loads, href: "/containers" },
  ].filter((r) => r.count > 0);
  const todo = atRisk.length + todoRows.length;
  const TODO_ICON = { review: Receipt, failed: FileWarning, estimates: Hourglass, uncosted: FileText, held: AlertTriangle, unloaded: PackageOpen };
  const hasContainers = o.current.containers + o.previous.containers + o.todo.containers_without_cost + o.todo.containers_without_loads + atRisk.length > 0;

  // Nothing to show yet: a new company starts with its first arrival, not with an empty dashboard.
  if (!hasData && !hasContainers && todo === 0 && !sp.notice && (await api.GET("/api/v1/containers")).data?.length === 0) redirect("/start");

  const paid = num(o.current.demurrage_paid);
  const avoided = num(o.current.demurrage_avoided);
  const variance = num(o.current.variance);

  return (
    <>
      {/* On a phone the menu that holds this button is folded away. */}
      <PageHeader title={t("title")} actions={<Link href="/start" className={`${btnPrimary} lg:hidden`}>{t("margins.first")}</Link>} />

      {sp.notice === "org-changed" ? (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 mb-6 flex items-start gap-3 text-sm">
          <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0 text-amber-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-amber-950">{t("orgChanged.title")}</p>
            <p className="mt-0.5 text-amber-900">{t("orgChanged.body")}</p>
          </div>
          <Link href="/overview" className="shrink-0 font-medium text-amber-950 underline underline-offset-2 hover:no-underline">{t("orgChanged.dismiss")}</Link>
        </div>
      ) : null}

      <Margins />

      {todo > 0 ? (
        <Panel title={t("todo.title")} right={<span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 font-medium tabular-nums">{todo}</span>} className="mb-6">
          <ul className="-my-2 divide-y divide-slate-100">
            {atRisk.map((c) => {
              const over = c.days_over ?? 0;
              const left = c.days_left ?? null;
              const late = over > 0 || c.dnd_risk === "INCURRING";
              return (
                <li key={c.container_id} className="py-2.5 flex items-center gap-3 text-sm">
                  <AlertTriangle className={`w-4 h-4 shrink-0 ${late ? "text-red-600" : "text-amber-600"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="font-mono font-medium text-slate-900">{c.container_number}</span>{" "}
                    <span className="text-slate-600">
                      {c.last_free_day === null || c.last_free_day === undefined || left === null
                        ? t("todo.exposedNoDate")
                        : late
                          ? t("todo.exposedLate", { days: over, date: dateShort(c.last_free_day, locale) })
                          : t("todo.exposedLeft", { days: Math.max(left, 0), date: dateShort(c.last_free_day, locale) })}
                    </span>
                    {num(c.amount_at_risk) > 0 ? <span className="ml-2 font-medium text-red-700 tabular-nums whitespace-nowrap">{t("todo.soFar", { amount: money(c.amount_at_risk, currency, locale) })}</span> : null}
                  </span>
                  <Link href={`/container/${c.container_id}#suivi`} className="shrink-0 inline-flex items-center gap-1 text-blue-700 hover:underline">{t("todo.open")}<ArrowRight className="w-3.5 h-3.5" aria-hidden /></Link>
                </li>
              );
            })}
            {todoRows.map((r) => {
              const Icon = TODO_ICON[r.icon];
              return (
                <li key={r.key} className="py-2.5 flex items-center gap-3 text-sm">
                  <Icon className={`w-4 h-4 shrink-0 ${r.key === "failed" ? "text-red-600" : r.key === "review" ? "text-blue-600" : "text-slate-500"}`} aria-hidden />
                  <span className="min-w-0 flex-1 text-slate-600">{t(`todo.${r.key}` as never, { count: r.count, ...r.params } as never)}</span>
                  <Link href={r.href} className="shrink-0 inline-flex items-center gap-1 text-blue-700 hover:underline">{t(`todo.${r.action ?? `${r.key}Action`}` as never)}<ArrowRight className="w-3.5 h-3.5" aria-hidden /></Link>
                </li>
              );
            })}
          </ul>
        </Panel>
      ) : null}

      <details open={sp.months !== undefined} className="group">
        <summary className="mb-4 flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-card hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 [&::-webkit-details-marker]:hidden">
          <ChevronDown className="w-4 h-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden />
          <h2 className="text-sm font-semibold text-slate-900">{t("fees.title")}</h2>
          <span className="ml-auto text-sm tabular-nums text-slate-600">{hasData ? t("fees.summary", { fees: money(fees, currency, locale), months }) : t("fees.none", { months })}</span>
        </summary>
        <nav aria-label={t("window")} className="mb-4 inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-sm shadow-card">
          {WINDOWS.map((w) => (
            <Link key={w} href={`/overview?months=${w}`} scroll={false} aria-current={w === months ? "page" : undefined} className={`px-3 py-1.5 rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${w === months ? "bg-slate-900 text-white font-medium" : "text-slate-600 hover:bg-slate-100"}`}>
              {t("windowMonths", { months: w })}
            </Link>
          ))}
        </nav>
      {!hasData ? (
        <Panel className="mb-6">
          <div className="py-10 text-center max-w-md mx-auto">
            <PackageOpen className="w-8 h-8 mx-auto text-slate-400" aria-hidden />
            <h2 className="mt-3 font-semibold text-slate-900">{t("empty.title")}</h2>
            <p className="mt-1 text-sm text-slate-600">{t("empty.noArrivals", { months })}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2 text-sm">
              <Link href="/containers" className={btnPrimary}>{t("empty.goContainers")}</Link>
              {months !== 12 ? <Link href="/overview?months=12" className={btnSecondary}>{t("empty.widen")}</Link> : null}
            </div>
          </div>
        </Panel>
      ) : (
        <>
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 mb-6">
            <StatTile
              label={t("kpi.coef")}
              hint={t("kpi.coefHint")}
              value={coef !== null ? ratio(coef) : "—"}
              sub={coef !== null ? t("kpi.coefSub", { pct: pct((coef - 1) * 100, locale) }) : unvalued > 0 ? tm("line") : (leftOut ?? undefined)}
              delta={comparable && coef !== null && coefBefore !== null ? { text: signed(coef - coefBefore, 2), direction: Math.abs(coef - coefBefore) < 0.005 ? "flat" : coef > coefBefore ? "up" : "down", good: coef <= coefBefore, versus } : null}
              spark={coefSpark}
            />
            <StatTile
              label={t("kpi.fees")}
              hint={t("kpi.feesHint")}
              value={money(fees, currency, locale)}
              sub={
                <>
                  {/* Over the same goods as the coefficient beside it and the bar below: the containers that carry a charge. */}
                  {t("kpi.feesSub", { fob: money(bare > 0 ? chargedFob : fob, currency, locale), containers: o.current.containers - bare })}
                  {bare > 0 ? <span className="block">{t("kpi.feesLeftOut", { count: bare, fob: money(o.current.uncharged_fob ?? null, currency, locale), missing: o.current.uncharged_fob_missing_lines ?? 0 })}</span> : null}
                  {estimated > 0 ? <span className="block font-medium text-violet-800">{t("kpi.feesEstimated", { amount: money(estimated, currency, locale) })}</span> : null}
                </>
              }
              href={`/reports?group_by=cost_type&from=${current.from}&to=${current.to}`}
            />
            <StatTile
              label={t("kpi.variance")}
              hint={t("kpi.varianceHint")}
              value={o.current.variance_pairs > 0 ? `${variance > 0 ? "+" : variance < 0 ? "−" : ""}${money(Math.abs(variance), currency, locale)}` : "—"}
              tone={o.current.variance_pairs > 0 && variance > 0 ? "warning" : "default"}
              sub={o.current.variance_pairs > 0 ? t("kpi.varianceSub", { pairs: o.current.variance_pairs, estimated: money(o.current.variance_estimated, currency, locale) }) : t("kpi.varianceNone")}
              href="/reports/variance"
            />
            <StatTile
              label={t("kpi.dnd")}
              hint={t("kpi.dndHint")}
              value={money(paid, currency, locale)}
              tone={paid > 0 ? "danger" : "default"}
              delta={comparable ? change(paid, num(o.previous.demurrage_paid), false) : null}
              sub={[avoided > 0 ? t("kpi.dndAvoided", { amount: money(avoided, currency, locale) }) : null, num(o.todo.amount_at_risk) > 0 ? t("kpi.dndAtRisk", { amount: money(o.todo.amount_at_risk, currency, locale) }) : null].filter(Boolean).join(" · ") || undefined}
              href="/reports#dnd"
            />
          </div>
          <FobMissing lines={unvalued} href={rateHref} className="-mt-3 mb-6" />
          {/* Every figure of this page is over the containers that carry a charge, the goods' value included. */}
          <WithoutCharge of={o.current} rate={heldRate(o.current, unrated)} currency={currency} className="-mt-3 mb-6" />

          <div className="grid gap-6 xl:grid-cols-3 mb-6 items-start">
            <Panel
              title={t("structure.title")}
              subtitle={t("structure.subtitle")}
              right={<Link href={`/reports?group_by=month&from=${current.from}&to=${current.to}`} className="text-blue-700 hover:underline">{t("seeTable")}</Link>}
              className="xl:col-span-2"
            >
              <StackedColumns columns={columns} currency={currency} locale={locale} familyLabels={familyLabels} totalLabel={t("structure.total")} />
              {undated && num(undated.allocated) > 0 ? <p className="mt-3 text-xs text-slate-500">{t("structure.undated", { amount: money(undated.allocated, currency, locale) })}</p> : null}
            </Panel>

            <Panel title={t("breakdown.title")} subtitle={t("breakdown.subtitle", { landed: money(o.current.landed, currency, locale) })}>
              {chargedFob === null ? (
                unvalued > 0 ? <FobMissing lines={unvalued} /> : <WithoutCharge of={o.current} href={null} />
              ) : (
                <BreakdownBar fob={chargedFob} families={foldFamilies(o.by_cost_type as Record<string, string> | undefined)} currency={currency} locale={locale} fobLabel={t("breakdown.fob")} familyLabels={familyLabels} ofFobLabel={t("breakdown.ofFob")} dense />
              )}
            </Panel>
          </div>

          <Panel title={t("suppliers.title")} subtitle={t("suppliers.subtitle")}>
            <RankBars rows={suppliers} empty={t("suppliers.empty")} />
          </Panel>
        </>
      )}
      </details>
    </>
  );
}
