import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { getLocale, getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { Card, PageHeader, btnSecondary, input, label, td, tdRight, th, thRight } from "@/components/layout/AppShell";
import BreakdownBar from "@/components/charts/BreakdownBar";
import StackedColumns from "@/components/charts/StackedColumns";
import StackedRows from "@/components/charts/StackedRows";
import { COST_FAMILIES, foldFamilies, type CostFamily } from "@/components/charts/families";
import { Money } from "@/components/shared/Money";
import Panel from "@/components/ui/Panel";
import ScrollRegion from "@/components/shared/ScrollRegion";
import { monthLabel, monthTitle } from "@/features/overview/period";
import { api, type DndAnalysis, type LandedCostAnalysis } from "@/lib/api/client";
import { dateShort, daysUntil, money, pct, qty } from "@/lib/format";
import FobMissing, { FobMissingLine } from "@/features/report/FobMissing";
import WithoutCharge, { WithoutChargeLine, heldRate } from "@/features/report/WithoutCharge";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reports");
  return { title: t("title") };
}

const GROUPS = ["supplier", "route", "month", "cost_type"] as const;
type Group = (typeof GROUPS)[number];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ group_by?: string; from?: string; to?: string }> }) {
  const [sp, t, tc, tt, trisk, tfam, locale] = await Promise.all([searchParams, getTranslations("reports"), getTranslations("common"), getTranslations("domain.costType"), getTranslations("domain.risk"), getTranslations("costFamily"), getLocale()]);
  const groupBy: Group = (GROUPS as readonly string[]).includes(sp.group_by ?? "") ? (sp.group_by as Group) : "supplier";
  const isDate = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const period = { period_from: isDate(sp.from), period_to: isDate(sp.to) };
  const [lc, dnd] = await Promise.all([
    api.GET("/api/v1/reports/landed-cost", { params: { query: { group_by: groupBy, ...period } } }),
    api.GET("/api/v1/reports/dnd", { params: { query: period } }),
  ]);
  const a: LandedCostAnalysis | undefined = lc.data;
  const d: DndAnalysis | undefined = dnd.data;
  const cur = a?.base_currency ?? "EUR";
  const bucketLabel = (b: { key: string; label: string }) => (groupBy === "cost_type" && tt.has(b.key as never) ? tt(b.key as never) : b.label === "unknown route" ? t("unknownRoute") : b.label === "unknown supplier" ? t("unknownSupplier") : b.label);
  const familyLabels = Object.fromEntries(COST_FAMILIES.map((f) => [f, tfam(f)])) as Record<CostFamily, string>;
  const ratio = (v: number) => new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  const unrated = a?.orders_without_fx_rate ?? [];
  const rateHref = unrated.length === 1 ? `/purchase-orders/${unrated[0].id}#taux` : "/purchase-orders";
  type Row = LandedCostAnalysis["totals"];
  const sub = (text: string) => <span className="block text-xs font-normal text-slate-500">{text}</span>;
  // One basis per row: while part of a row's containers is left out, its lines, quantity and goods'
  // value are those its landed cost is over, what was left out said under each. A row wholly left out
  // shows its own goods, and its charges as held rather than as 0.
  const basisCells = (b: Row) => {
    const partly = groupBy !== "cost_type" && (b.charged_lines ?? 0) > 0 && b.containers_without_charge > 0;
    const leftLines = partly ? b.load_count - (b.charged_lines ?? 0) : 0;
    const leftQty = partly ? Number(b.quantity) - Number(b.charged_quantity ?? 0) : 0;
    const missing = b.uncharged_fob_missing_lines ?? 0;
    const held = groupBy !== "cost_type" && (b.charged_lines ?? 0) === 0 && (b.containers_held ?? 0) > 0;
    return (
      <>
        <td className={tdRight}>{partly ? b.charged_lines : b.load_count}{leftLines > 0 ? sub(t("skuLeftOutQty", { quantity: qty(leftLines, locale) })) : null}</td>
        <td className={tdRight}>{qty(partly ? b.charged_quantity ?? 0 : b.quantity, locale)}{leftQty > 0 ? sub(t("skuLeftOutQty", { quantity: qty(leftQty, locale) })) : null}</td>
        <td className={tdRight}><Money amount={partly ? b.charged_fob : b.fob} currency={cur} />{partly && (Number(b.uncharged_fob ?? 0) > 0 || missing > 0) ? sub(t("leftOutFob", { amount: money(b.uncharged_fob ?? "0", cur, locale), missing })) : null}</td>
        <td className={tdRight}>{held ? <span className="text-amber-800">{t("heldFees")}</span> : <Money amount={b.allocated} currency={cur} />}</td>
      </>
    );
  };
  const csvQuery = new URLSearchParams({ locale, ...(period.period_from ? { period_from: period.period_from } : {}), ...(period.period_to ? { period_to: period.period_to } : {}) }).toString();
  // Why a line's "avoided" is what it is, from the API's rule code and its own figures — no longer a
  // parse of an English sentence.
  const dndRuleText = (l: { rule_code: string; days?: number | null; daily_rate?: string | null }) => {
    switch (l.rule_code) {
      case "DND_AVOIDED_ESTIMATED":
        return l.days != null && l.daily_rate != null ? t("dndRule.estimable", { days: l.days, rate: money(l.daily_rate, cur, locale) }) : t("dndRule.unknown");
      case "DND_AVOIDED_NO_RATE":
        return t("dndRule.noRateCard", { demurrage: tt("DEMURRAGE") });
      case "DND_AVOIDED_NO_ALERT":
        return t("dndRule.noAlert");
      default:
        return t("dndRule.unknown");
    }
  };

  // `DndAtRiskLine.rule`, unlike the line above, is already one of three machine codes (the API no
  // longer sends an English sentence here) — the front just formats its own params
  // (`last_free_day`, `dnd_risk`) into the matching sentence instead of pattern-matching prose.
  const atRiskRuleText = (row: { rule: string; last_free_day: string | null; dnd_risk: string }) => {
    switch (row.rule) {
      case "DND_AT_RISK_OVERDUE":
        return t("dndRule.lfdOver", { date: dateShort(row.last_free_day, locale) });
      case "DND_AT_RISK_DAYS_LEFT": {
        const days = Math.max(daysUntil(row.last_free_day) ?? 0, 0);
        return t("dndRule.lfdLeft", { date: dateShort(row.last_free_day, locale), days });
      }
      case "DND_AT_RISK_NO_LFD":
        return t("dndRule.riskNoLfd", { risk: trisk.has(row.dnd_risk.toUpperCase() as never) ? trisk(row.dnd_risk.toUpperCase() as never) : row.dnd_risk });
      default:
        return t("dndRule.unknown");
    }
  };

  return (
    <>
      <PageHeader title={t("title")} actions={<Link href="/reports/variance" className="text-sm text-blue-600 hover:underline">{t("variance")}</Link>} />

      <form method="get" className="flex flex-wrap items-end gap-3 mb-6">
        <div><label className={label} htmlFor="group_by">{t("groupBy")}</label><select id="group_by" name="group_by" defaultValue={groupBy} className={input}>{GROUPS.map((g) => <option key={g} value={g}>{t(`group.${g}`)}</option>)}</select></div>
        <div><label className={label} htmlFor="from">{t("from")}</label><input id="from" name="from" type="date" defaultValue={period.period_from ?? ""} className={input} /></div>
        <div><label className={label} htmlFor="to">{t("to")}</label><input id="to" name="to" type="date" defaultValue={period.period_to ?? ""} className={input} /></div>
        <button type="submit" className={btnSecondary}>{t("apply")}</button>
      </form>

      <FobMissing lines={a?.totals.fob_missing_lines} href={rateHref} className="mb-6" />
      <WithoutCharge of={a?.totals} rate={heldRate(a?.totals, unrated)} currency={cur} className="mb-6" />

      {a && a.buckets.length > 0 ? (
        <Panel title={t(`chart.${groupBy}.title`)} className="mb-6">
          {groupBy === "month" ? (
            <StackedColumns
              columns={a.buckets.filter((b) => b.key !== "unknown").map((b) => ({ key: b.key, label: monthLabel(b.key, locale, true), title: monthTitle(b.key, locale), families: foldFamilies(b.by_cost_type as Record<string, string>), note: t("chart.loads", { count: b.load_count }) }))}
              currency={cur}
              locale={locale}
              familyLabels={familyLabels}
              totalLabel={t("chart.total")}
            />
          ) : groupBy === "cost_type" ? (
            a.totals.charged_fob === null ? (
              a.totals.fob_missing ? <FobMissing lines={a.totals.fob_missing_lines} href={null} /> : <WithoutCharge of={a.totals} href={null} />
            ) : <BreakdownBar fob={Number(a.totals.charged_fob)} families={foldFamilies(a.totals.by_cost_type as Record<string, string>)} currency={cur} locale={locale} fobLabel={t("chart.fob")} familyLabels={familyLabels} ofFobLabel={t("chart.ofFob")} />
          ) : (
            <StackedRows
              rows={a.buckets.map((b) => ({ key: b.key, label: bucketLabel(b), fob: b.charged_fob === null ? 0 : Number(b.charged_fob), families: foldFamilies(b.by_cost_type as Record<string, string>), display: b.coefficient === null ? "—" : ratio(Number(b.coefficient)) }))}
              currency={cur}
              locale={locale}
              familyLabels={familyLabels}
              ofFobLabel={t("chart.ofFob")}
            />
          )}
        </Panel>
      ) : null}

      <Card title={t("landed")} className="mb-6">
        <ScrollRegion label={t("landed")}>
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="border-b border-slate-200"><tr><th className={th}>{t("th.label")}</th><th className={thRight}>{t("th.loads")}</th><th className={thRight}>{t("th.quantity")}</th><th className={thRight}>{t("th.fob")}</th><th className={thRight}>{t("th.allocated")}</th><th className={thRight}>{t("th.landed")}</th><th className={thRight}>{t("th.estimated")}</th><th className={thRight}>{t("th.freightShare")}</th></tr></thead>
            <tbody className="divide-y divide-slate-200">
              {!a || a.buckets.length === 0 ? <tr><td colSpan={8} className="px-5 py-8 text-center text-sm text-slate-500">{t("empty")}</td></tr> : (
                <>
                  {a.buckets.map((b) => (
                    <tr key={b.key} className="hover:bg-slate-50">
                      <td className={td}>
                        {bucketLabel(b)}
                        {groupBy !== "cost_type" ? (
                          <>
                            {b.fob === null ? <FobMissingLine /> : null}
                            <WithoutChargeLine of={b} />
                          </>
                        ) : null}
                      </td>
                      {basisCells(b)}
                      <td className={`${tdRight} font-medium`}><Money amount={b.landed} currency={cur} /></td>
                      <td className={`${tdRight} text-slate-600`}>{Number(b.estimated) > 0 ? <Money amount={b.estimated} currency={cur} /> : "—"}</td>
                      <td className={tdRight}>{b.freight_share_pct != null ? pct(b.freight_share_pct, locale) : "—"}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-medium">
                    <td className={td}>{tc("total")}<WithoutChargeLine of={a.totals} /></td>{basisCells(a.totals)}<td className={tdRight}><Money amount={a.totals.landed} currency={cur} /></td>
                    <td className={`${tdRight} text-slate-600`}>{Number(a.totals.estimated) > 0 ? <Money amount={a.totals.estimated} currency={cur} /> : "—"}</td>
                    <td className={tdRight}>{a.totals.freight_share_pct != null ? pct(a.totals.freight_share_pct, locale) : "—"}</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </ScrollRegion>
      </Card>

      <div id="dnd" className="mb-6 scroll-mt-20">
        <Card title={t("dnd")}>
          <div className="px-5 py-3 flex gap-8 border-b border-slate-200 text-sm">
            <div><div className="text-xs text-slate-500">{t("th.paid")}</div><div className="font-semibold tabular-nums text-red-700"><Money amount={d?.paid ?? "0.00"} currency={cur} /></div></div>
            <div><div className="text-xs text-slate-500">{t("th.avoided")}</div>{/* Nothing estimable is no figure, not « 0,00 € évités » beside lines that each say "not estimable". */}
              <div className="font-semibold tabular-nums text-emerald-700">{d && d.estimable > 0 ? <Money amount={d.avoided} currency={cur} /> : <span className="text-slate-500">—</span>}</div></div>
          </div>
          {(d?.at_risk?.length ?? 0) > 0 ? (
            <div className="px-5 py-3 border-b border-amber-200 bg-amber-50/60 text-sm">
              <div className="text-xs font-semibold text-amber-900 mb-2">{t("atRiskTitle")}</div>
              <ul className="space-y-2">
                {d!.at_risk!.map((row) => (
                  <li key={row.container_id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <Link href={`/container/${row.container_id}#suivi`} className="font-medium text-slate-900 hover:text-blue-700">{row.container_number}</Link>
                    <span className="text-xs text-amber-800">{atRiskRuleText(row)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="border-b border-slate-200"><tr><th className={th}>{t("th.container")}</th><th className={thRight}>{t("th.paid")}</th><th className={thRight}>{t("th.avoided")}</th><th className={th}>{t("th.rule")}</th></tr></thead>
              <tbody className="divide-y divide-slate-200">
                {!d || d.lines.length === 0 ? <tr><td colSpan={4} className="px-5 py-6 text-center text-sm text-slate-500">{t("dndEmpty")}</td></tr> : d.lines.map((l) => (
                  <tr key={l.container_id}><td className={td}><Link href={`/container/${l.container_id}`} className="font-medium text-slate-900 hover:text-blue-700">{l.container_number}</Link></td><td className={tdRight}><Money amount={l.paid} currency={cur} /></td><td className={tdRight}>{l.avoided != null ? <Money amount={l.avoided} currency={cur} /> : <span className="text-slate-500">{t("notEstimable")}</span>}</td><td className={`${td} text-xs text-slate-500 whitespace-normal max-w-md`}>{dndRuleText(l)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card title={t("exports")}>
        <div className="p-5 flex flex-wrap gap-3">
          {(["landed-costs", "costs", "purchase-orders", "containers"] as const).map((n) => (
            <a key={n} href={`/api/exports/${n}?${csvQuery}`} className={btnSecondary}><Download className="w-4 h-4 mr-2" />{t(`export.${n}`)}</a>
          ))}
        </div>
      </Card>
    </>
  );
}
