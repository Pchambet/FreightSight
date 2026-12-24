import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { LockKeyhole } from "lucide-react";
import Notice from "@/components/ui/Notice";
import { PageHeader } from "@/components/layout/AppShell";
import Weights from "@/components/charts/Weights";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import Breadcrumb from "@/components/shared/Breadcrumb";
import CollapsibleSection, { folds } from "@/components/shared/CollapsibleSection";
import Band from "@/components/ui/Band";
import Menu, { menuItem } from "@/components/ui/Menu";
import Todo from "@/features/overview/Todo";
import AcknowledgeDrift from "@/features/periods/AcknowledgeDrift";
import PeriodActions from "@/features/periods/PeriodActions";
import { isPeriodKey, periodTitle, signedMoney } from "@/features/periods/format";
import FobMissing, { FobMissingLine } from "@/features/report/FobMissing";
import { api, type Schemas } from "@/lib/api/client";
import { dateShort, money, pct, ratio } from "@/lib/format";

type Params = { params: Promise<{ period: string }> };
type Accrual = Schemas["PeriodAccrual"];

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const [{ period }, locale] = await Promise.all([params, getLocale()]);
  return { title: isPeriodKey(period) ? periodTitle(period, locale) : period };
}

const th = "px-3 py-3 font-medium first:pl-5 last:pr-5";
const td = "px-3 py-3 first:pl-5 last:pr-5";
const card = "mb-6 overflow-x-auto rounded-xl border border-slate-200 bg-white";

/** One question: can this month go to the books, and at what cost. */
export default async function PeriodPage({ params }: Params) {
  const { period } = await params;
  if (!isPeriodKey(period)) notFound();
  const [t, tt, tr, locale, res, me, variance] = await Promise.all([
    getTranslations("periods"),
    getTranslations("domain.costType"),
    getTranslations("reports"),
    getLocale(),
    api.GET("/api/v1/periods/{period}", { params: { path: { period } } }),
    api.GET("/api/v1/me"),
    api.GET("/api/v1/reports/variance", { params: { query: { period } } }),
  ]);
  if (res.response.status === 404) notFound();
  const title = periodTitle(period, locale);
  const back = <Breadcrumb backHref="/reports?group_by=month" backLabel={tr("title")} />;
  if (res.error || !res.data) return <>{back}<PageHeader title={title} /><ApiErrorNotice error={res.error} retryHref={`/periods/${period}`} /></>;

  const { summary: s, readiness, drift_lines: lines, base_currency: currency } = res.data;
  const closed = s.status === "closed";
  const canDecide = me.data?.role === "OWNER" || me.data?.role === "ADMIN";
  const eur = (v: string | number | null | undefined) => money(v, currency, locale);
  const signed = (v: string | number) => signedMoney(v, (n) => eur(n));
  const type = (code: string) => (tt.has(code) ? tt(code) : code);
  // Today's figures of a month holding an order with no exchange rate are unknown, the drift with them.
  const unrated = readiness?.orders_without_fx_rate ?? [];
  const rateHref = unrated.length ? `/purchase-orders/${unrated[0].id}#taux` : "/purchase-orders";
  const outstanding = Number(s.drift_outstanding ?? s.drift ?? 0);
  const estimated = Number(readiness?.estimated_total ?? 0);
  const held = readiness?.containers_held ?? 0;
  const accruals = res.data.accruals ?? [];
  // A closed month reads as the close booked it: every container's goods, one with no charge at its purchase price.
  const cost = closed ? (s.frozen_stock ?? s.landed) : s.landed;
  const goods = closed ? s.fob : (s.charged_fob ?? s.fob);
  // Fees weigh on the goods they were charged on, like the coefficient.
  const charged = Number(s.charged_fob ?? s.fob);

  // What is worth settling before the close. Only an order with no exchange rate refuses it.
  const todo = readiness ? [
    ...unrated.map((o) => ({ key: o.id, href: `/purchase-orders/${o.id}#taux`, text: t("ready.norate", { order: o.po_number }), late: true })),
    ...[
      { key: "invoices", count: readiness.invoices_to_review, href: "/invoices?filter=review" },
      { key: "estimates", count: readiness.containers_with_estimates.length, href: "/containers?view=estimated" },
      // With no exchange rate, charges cannot be placed: the order above says it, and these follow from it.
      { key: "unallocated", count: readiness.unallocated_costs - (readiness.costs_awaiting_rate ?? 0), href: "/containers" },
      { key: "nocost", count: readiness.containers_without_cost - held, href: "/containers?view=nocost" },
      // Charges on file that cannot be placed yet: not a container "with no cost".
      { key: "held", count: held - (readiness.containers_awaiting_rate ?? 0), href: "/containers" },
    ].filter((r) => r.count > 0).map((r) => ({ key: r.key, href: r.href, text: t(`ready.${r.key}` as "ready.invoices", { count: r.count }) })),
  ] : [];

  const files: [string, string][] = [
    ...(closed
      ? ([
          [`period-close?period=${period}`, t("exports.close")],
          [`sku-costs?period=${period}&basis=last`, t("exports.skuLast")],
          [`sku-costs?period=${period}&basis=average`, t("exports.skuAverage")],
        ] as [string, string][])
      : []),
    ...(accruals.length ? ([[`period-accruals?period=${period}`, t("exports.accruals")]] as [string, string][]) : []),
    ...(closed && lines.length ? ([[`period-drift?period=${period}`, t("exports.drift")]] as [string, string][]) : []),
  ];
  const fees = Object.entries(s.by_cost_type).filter(([code, amount]) => code !== "IMPORT_VAT" && Number(amount) !== 0).sort((x, y) => Number(y[1]) - Number(x[1]));
  const boxes = [...Map.groupBy(accruals, (a: Accrual) => a.container_id).values()];
  const gaps = variance.data?.pairs ? variance.data : null;

  return (
    <>
      {back}
      <PageHeader
        title={<span className="flex items-center gap-2.5">{closed ? <LockKeyhole className="h-5 w-5 text-slate-500" aria-hidden /> : null}{title}</span>}
        subtitle={closed ? t("closedOn", { date: dateShort(s.closed_at, locale), by: s.closed_by_name ?? "—" }) : undefined}
        actions={
          <div className="flex flex-wrap items-start gap-2">
            {files.length ? <Menu label={tr("exports")}>{files.map(([href, label]) => <a key={href} href={`/api/exports/${href}&locale=${locale}`} className={menuItem}>{label}</a>)}</Menu> : null}
            <PeriodActions period={period} title={periodTitle(period, locale, true)} status={closed ? "closed" : "open"} canClose={canDecide} canReopen={canDecide} estimated={estimated > 0 ? eur(estimated) : null} blockedBy={unrated.map((o) => o.po_number)} />
          </div>
        }
      />
      {closed ? <FobMissing lines={s.fob_missing_lines} href={rateHref} className="mb-6" /> : null}
      {closed && s.containers_without_charge ? <Notice className="mb-6">{t("frozenBare", { count: s.containers_without_charge })}</Notice> : null}

      <Band
        figure={eur(cost)}
        says={cost === null ? t(unrated.length || s.fob_missing_lines ? "costWaits" : "costNone") : [t("costFor", { bought: eur(goods) }), !closed && estimated > 0 ? tr("estimated", { amount: eur(estimated) }) : null].filter(Boolean).join(", ")}
        aside={
          closed ? (
            outstanding ? (
              <div className="self-center lg:text-right">
                <p className="font-display text-4xl leading-none text-amber-300 figure-proportional">{signed(outstanding)}</p>
                <p className="mt-3 text-lg text-slate-200">{t("since")}</p>
              </div>
            ) : null
          ) : <Todo lines={todo} />
        }
      >
        {s.coefficient == null ? null : <p className="mt-6 text-lg">{t("coefficient", { value: ratio(s.coefficient, locale) })}</p>}
      </Band>

      {closed && lines.length ? (
        <section aria-labelledby="moved" className={card}>
          <h2 id="moved" className="px-5 pt-5 text-lg font-medium">{t("moved.title")}</h2>
          <ul className="mt-2 divide-y divide-slate-100">
            {lines.map((l) => (
              <li key={l.container_id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3 text-base">
                <Link href={`/container/${l.container_id}`} className="font-medium hover:text-blue-700">{l.container_number}</Link>
                <span className="min-w-0 flex-1 text-slate-600">
                  {l.reason === "left_period" || l.reason === "joined_period"
                    ? t(`moved.${l.reason}`)
                    : [...l.costs_changed.map((c) => [type(c.cost_type), c.invoice_number].filter(Boolean).join(" ")), l.costs_deleted ? t("moved.deleted", { count: l.costs_deleted }) : null].filter(Boolean).join(", ") || t("moved.costs")}
                </span>
                <span className="font-semibold tabular-nums">{l.difference === null ? "—" : signed(l.difference)}</span>
                {l.fob_missing ? <FobMissingLine href={`/container/${l.container_id}`} /> : null}
              </li>
            ))}
          </ul>
          <div className="border-t border-slate-200 px-5 py-4">
            {s.acknowledged_at ? <p className="text-base text-slate-700">{t("ack.state", { amount: signed(s.drift_acknowledged ?? 0), date: dateShort(s.acknowledged_at, locale) })}{s.acknowledged_note ? <span className="text-slate-600"> {s.acknowledged_note}</span> : null}</p> : null}
            {s.drift !== null && outstanding ? (canDecide ? <div className={s.acknowledged_at ? "mt-3" : ""}><AcknowledgeDrift period={period} outstanding={signed(outstanding)} /></div> : <p className="text-base text-slate-600">{t("ack.needsRole")}</p>) : null}
          </div>
        </section>
      ) : null}

      {fees.length ? (
        <div className={card}>
          <Weights
            head={[tr("th.cost_type"), tr("th.amount"), tr("th.share")]}
            rows={fees.map(([code, amount]) => {
              const share = charged > 0 ? Number(amount) / charged : null;
              return { key: code, name: type(code), share: share ?? Number(amount), cells: [eur(amount), share === null ? "—" : pct(share * 100, locale, 1)] };
            })}
          />
        </div>
      ) : null}

      {boxes.length ? (
        <section aria-labelledby="attendues" className={card}>
          <h2 id="attendues" className="px-5 pt-5 text-lg font-medium">{t("accruals.title")}</h2>
          <table className="w-full text-base">
            <thead className="border-b border-slate-200 text-left text-sm text-slate-600">
              <tr>
                <th scope="col" className={th}>{t("accruals.container")}</th>
                <th scope="col" className={`${th} max-sm:hidden`}>{t("accruals.arrived")}</th>
                <th scope="col" className={`${th} max-md:hidden`}>{t("accruals.fees")}</th>
                <th scope="col" className={`${th} text-right`}>{t("accruals.amount")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {boxes.map((of) => (
                <tr key={of[0].container_id} className="hover:bg-slate-50">
                  <td className={td}><Link href={`/container/${of[0].container_id}`} className="font-medium hover:text-blue-700">{of[0].container_number}</Link></td>
                  <td className={`${td} whitespace-nowrap text-slate-600 max-sm:hidden`}>{dateShort(of[0].arrived_on, locale)}</td>
                  <td className={`${td} text-slate-600 max-md:hidden`}>{of.length > 2 ? t("accruals.count", { count: of.length }) : of.map((a) => type(a.cost_type)).join(", ")}</td>
                  <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{eur(of.reduce((sum, a) => sum + Math.round(Number(a.amount_base) * 100), 0) / 100)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-slate-200 font-semibold">
              <tr><th scope="row" className={`${td} text-left font-semibold`}>{t("accruals.total")}</th><td className="max-sm:hidden" /><td className="max-md:hidden" /><td className={`${td} whitespace-nowrap text-right tabular-nums`}>{eur(res.data.accruals_total)}</td></tr>
            </tfoot>
          </table>
        </section>
      ) : null}

      {gaps ? (
        <div className={folds}>
          <CollapsibleSection id="ecarts" title={t("gaps.title")}>
            <table className="w-full text-base">
              <thead className="border-b border-slate-200 text-sm text-slate-600">
                <tr><th scope="col" className={`${th} text-left`}>{tr("th.cost_type")}</th>{(["estimated", "actual", "variance"] as const).map((k) => <th key={k} scope="col" className={`${th} text-right ${k === "variance" ? "" : "max-sm:hidden"}`}>{t(`gaps.${k}`)}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gaps.by_cost_type.map((r) => (
                  <tr key={r.key}><td className={td}>{type(r.key)}</td><td className={`${td} text-right tabular-nums text-slate-600 max-sm:hidden`}>{eur(r.estimated)}</td><td className={`${td} text-right tabular-nums text-slate-600 max-sm:hidden`}>{eur(r.actual)}</td><td className={`${td} text-right font-semibold tabular-nums`}>{signed(r.variance)}</td></tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 font-semibold">
                <tr><th scope="row" className={`${td} text-left font-semibold`}>{t("accruals.total")}</th><td className={`${td} text-right tabular-nums max-sm:hidden`}>{eur(gaps.estimated)}</td><td className={`${td} text-right tabular-nums max-sm:hidden`}>{eur(gaps.actual)}</td><td className={`${td} text-right tabular-nums`}>{signed(gaps.variance)}</td></tr>
              </tfoot>
            </table>
          </CollapsibleSection>
        </div>
      ) : null}
    </>
  );
}
