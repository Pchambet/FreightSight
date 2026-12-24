import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { getLocale, getTranslations } from "next-intl/server";
import { LockKeyhole } from "lucide-react";
import { PageHeader, btnSecondary } from "@/components/layout/AppShell";
import Weights, { type Weight } from "@/components/charts/Weights";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import Estimated from "@/components/shared/Estimated";
import Band from "@/components/ui/Band";
import Menu, { menuItem } from "@/components/ui/Menu";
import { periodTitle, signedMoney } from "@/features/periods/format";
import FobMissing, { FobMissingLine } from "@/features/report/FobMissing";
import PeriodPicker from "@/features/report/PeriodPicker";
import WithoutCharge, { WithoutChargeLine, heldRate } from "@/features/report/WithoutCharge";
import { askedPeriod } from "@/features/report/auditPeriods";
import { api, type LandedCostAnalysis, type Schemas } from "@/lib/api/client";
import { money, moneyWhole, pct, ratio } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reports");
  return { title: t("title") };
}

const GROUPS = ["supplier", "month", "route", "cost_type"] as const;
type Group = (typeof GROUPS)[number];
type Bucket = LandedCostAnalysis["totals"];
const UNKNOWN = "unknown";

/** One question: what do my purchases cost on top of their price, and where does it weigh. */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ group_by?: string; preset?: string; from?: string; to?: string }> }) {
  const [sp, t, ts, tt, locale] = await Promise.all([searchParams, getTranslations("reports"), getTranslations("sheet"), getTranslations("domain.costType"), getLocale()]);
  const group: Group = GROUPS.find((g) => g === sp.group_by) ?? "supplier";
  const period = askedPeriod(sp, null);
  const dates = { period_from: period.from, period_to: period.to };
  // What the address keeps from one tab to the next, and takes along to the report.
  const kept: Record<string, string> = period.preset === "custom" ? { from: period.from!, to: period.to! } : period.preset ? { preset: period.preset } : {};
  const [report, org, months] = await Promise.all([
    api.GET("/api/v1/reports/landed-cost", { params: { query: { group_by: group, ...dates } } }),
    api.GET("/api/v1/organization"),
    group === "month" ? api.GET("/api/v1/periods") : null,
  ]);
  const a = report.data;
  const address = (query: Record<string, string>) => `/reports?${new URLSearchParams(query)}`;
  const csv = new URLSearchParams({ locale, ...(period.from ? { period_from: period.from, period_to: period.to! } : {}) });

  const header = (
    <PageHeader
      title={t("title")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker key={JSON.stringify(kept)} path="/reports" keep={group === "supplier" ? {} : { group_by: group }} all value={period.preset} from={period.from} to={period.to} />
          <Menu label={t("exports")}>
            {(["landed-costs", "costs", "purchase-orders", "containers"] as const).map((n) => <a key={n} href={`/api/exports/${n}?${csv}`} className={menuItem}>{t(`export.${n}`)}</a>)}
          </Menu>
          <Link href={`/cost-audit?${new URLSearchParams(kept)}`} className={btnSecondary}>{ts("actions.open")}</Link>
        </div>
      }
    />
  );
  if (!a) return <>{header}<ApiErrorNotice error={report.error} retryHref={address({ group_by: group, ...kept })} /></>;

  const currency = a.base_currency;
  const whole = (v: string | null | undefined) => moneyWhole(v, currency, locale);
  const assumed = (org.data?.settings as Record<string, string | undefined> | undefined)?.assumed_coefficient ?? null;
  const unrated = a.orders_without_fx_rate ?? [];
  const locked = new Map((months?.data?.periods ?? []).filter((p) => p.status === "closed").map((p) => [p.period, p]));

  /** The goods the landed cost is over: a box with no charge at all is in neither figure, and said under the name. */
  const bought = (b: Bucket) => (b.charged_lines && b.containers_without_charge ? b.charged_fob : b.fob);
  const name = (b: Bucket) => {
    if (group === "cost_type") return tt.has(b.key as never) ? tt(b.key as never) : b.label;
    if (b.key === UNKNOWN) return t(`unknown.${group}`);
    if (group === "supplier") return <Link href={`/purchase-orders?q=${encodeURIComponent(b.label)}`} className="hover:text-blue-700">{b.label}</Link>;
    if (group === "route") return b.label;
    const closed: Schemas["PeriodSummary"] | undefined = locked.get(b.key);
    const moved = Number(closed?.drift_outstanding ?? 0);
    return (
      <>
        <Link href={`/periods/${b.key}`} className="hover:text-blue-700">{periodTitle(b.key, locale)}</Link>
        {closed ? <LockKeyhole className="ml-2 inline h-4 w-4 align-[-2px] text-slate-400" role="img" aria-label={t("closed")} /> : null}
        {moved ? <span className="block text-sm font-normal text-amber-800">{t("moved", { amount: signedMoney(moved, (v) => money(v, currency, locale)) })}</span> : null}
      </>
    );
  };
  const goods = Number(a.totals.charged_fob ?? 0);
  const rows: Weight[] =
    group === "cost_type"
      ? a.buckets.filter((b) => b.key !== "IMPORT_VAT" && Number(b.allocated) !== 0).map((b) => {
          const share = goods > 0 ? Number(b.allocated) / goods : null;
          return { key: b.key, name: name(b), share, cells: [whole(b.allocated), share === null ? "—" : pct(share * 100, locale, 1)] };
        })
      : a.buckets.map((b) => {
          const held = !b.charged_lines && b.containers_held ? <span className="font-normal text-amber-800">{t("held")}</span> : null;
          return {
            key: b.key,
            name: <>{name(b)}{b.fob === null ? <FobMissingLine /> : null}<WithoutChargeLine of={b.fob === null ? { containers_without_charge: (b.containers_without_charge ?? 0) - (b.containers_awaiting_rate ?? 0), containers_held: (b.containers_held ?? 0) - (b.containers_awaiting_rate ?? 0) } : b} /></>,
            share: b.coefficient === null ? null : Math.max(Number(b.coefficient) - 1, 0),
            cells: [
              whole(bought(b)),
              held ?? (b.charged_lines ? <><Estimated when={group === "month" && Number(b.estimated) > 0} />{whole(b.allocated)}</> : "—"),
              <span key="c" className={assumed && b.coefficient && Number(b.coefficient) > Number(assumed) ? "text-red-700" : ""}>{ratio(b.coefficient, locale)}</span>,
            ],
          };
        });
  // A closed month whose containers have all moved to another month is still to be settled: from what the close booked.
  for (const p of locked.values()) {
    const inPeriod = !period.from || (p.period >= period.from.slice(0, 7) && p.period <= period.to!.slice(0, 7));
    if (!inPeriod || a.buckets.some((b) => b.key === p.period)) continue;
    rows.push({ key: p.period, name: name({ key: p.period } as Bucket), share: p.coefficient === null ? null : Math.max(Number(p.coefficient) - 1, 0), cells: [whole(p.charged_fob ?? p.fob), p.landed === null || !p.charged_fob ? "—" : whole(String(Number(p.landed) - Number(p.charged_fob))), ratio(p.coefficient, locale)] });
  }
  // Months follow one another; anything else starts with what weighs most.
  rows.sort((x, y) => (group === "month" ? Number(x.key === UNKNOWN) - Number(y.key === UNKNOWN) || y.key.localeCompare(x.key) : (y.share ?? -1) - (x.share ?? -1)));
  const head = group === "cost_type" ? [t("th.cost_type"), t("th.amount"), t("th.share")] : [t(`th.${group}`), t("th.bought"), t("th.fees"), t("th.coefficient")];

  return (
    <>
      {header}
      <FobMissing lines={a.totals.fob_missing_lines} orders={unrated.map((o) => o.po_number)} href={unrated.length === 1 ? `/purchase-orders/${unrated[0].id}#taux` : "/purchase-orders"} className="mb-6" />
      <WithoutCharge of={a.totals} rateSaid={!!a.totals.fob_missing_lines} rate={heldRate(a.totals, unrated)} currency={currency} className="mb-6" />
      {a.buckets.length ? (
        <Band
          figure={whole(a.totals.allocated)}
          says={[a.totals.charged_fob === null ? t("fees") : t("feesFor", { bought: whole(a.totals.charged_fob) }), Number(a.totals.estimated) > 0 ? t("estimated", { amount: whole(a.totals.estimated) }) : null].filter(Boolean).join(", ")}
          aside={a.totals.coefficient === null ? null : (
            <div className="self-center lg:text-right">
              <p className="font-display text-5xl leading-none figure-proportional">{ratio(a.totals.coefficient, locale)}</p>
              <p className="mt-3 text-lg text-slate-200">{assumed ? t("coefficientAgainst", { assumed: ratio(assumed, locale) }) : t("coefficient")}</p>
            </div>
          )}
        />
      ) : null}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <nav aria-label={t("tabs.label")} className="flex gap-1 overflow-x-auto border-b border-slate-200 px-3 py-2 text-base">
          {GROUPS.map((g) => <Link key={g} href={address({ ...(g === "supplier" ? {} : { group_by: g }), ...kept })} aria-current={g === group ? "true" : undefined} className={`rounded-md px-3 py-1.5 ${g === group ? "bg-slate-100 font-medium text-slate-900" : "text-slate-600 hover:text-slate-900"}`}>{t(`tabs.${g}`)}</Link>)}
        </nav>
        {rows.length ? <Weights head={head} rows={rows} /> : <p className="px-5 py-16 text-center text-slate-600">{t("empty")}</p>}
      </div>
    </>
  );
}
