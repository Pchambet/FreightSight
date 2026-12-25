import { getTranslations } from "next-intl/server";
import ScrollRegion from "@/components/shared/ScrollRegion";
import Logo from "@/components/ui/Logo";
import { band, bandFigure, h2, num, section, sheet, sheetFooter, sheetHeader, table, tdc, thc, thead, wide } from "@/features/report/sheetStyles";
import { heldParams } from "@/features/report/WithoutCharge";
import type { LandedCostReport } from "@/lib/api/client";
import { dateShort, money, qty, rate, ratio } from "@/lib/format";

export type SheetHeader = {
  issuer: string;
  subjectType: "container" | "purchase_order";
  subjectLabel: string;
  shipmentReference?: string | null;
  generatedAt: string;
  expiresAt?: string | null;
  sampleData?: boolean;
  /** The sender chose to leave vendors and invoice numbers out: the snapshot does not hold them. */
  redacted?: boolean;
};

/**
 * The landed cost of one container or one order, as a document that leaves the application: sent to
 * a buyer, an accountant, a prospect — people with no account. It is read in the order of their
 * questions: the figure, each article, the fees it comes from. An amount no invoice has settled yet
 * wears « ≈ », and the first lines say how much of the total that is.
 *
 * One component for the public page and for the sender's preview: what is checked before sending is
 * what is received. The language is the document's (`locale`), never the visitor's cookie.
 */
export default async function LandedCostSheet({ header, report, locale }: { header: SheetHeader; report: LandedCostReport; locale: "fr" | "en" }) {
  const [t, tt, tv, tw] = await Promise.all([
    getTranslations({ locale, namespace: "sheet" }),
    getTranslations({ locale, namespace: "domain.costType" }),
    getTranslations({ locale, namespace: "fobMissing" }),
    getTranslations({ locale, namespace: "withoutCharge" }),
  ]);
  const cur = report.base_currency;
  const eur = (v: string | number | null | undefined) => money(v, cur, locale);
  // The landed cost counts only the containers that carry a charge, measured against their goods
  // (`charged_fob`). A document sent before that existed counted every line, against the whole FOB.
  const counted = report.totals.charged_fob !== undefined;
  const goods = counted ? report.totals.charged_fob : report.totals.fob;
  const coefficient = counted ? report.coefficient : Number(report.totals.fob) > 0 ? Number(report.totals.landed) / Number(report.totals.fob) : null;
  const leftOut = report.containers_without_charge ?? 0;
  // Of those, the ones whose charges are on file but held: said apart, with the orders holding them.
  const held = Math.min(report.containers_held ?? 0, leftOut);
  // A superseded estimate is history, not part of this cost: only what counts today is listed.
  const fees = report.costs.filter((c) => !c.closed_at && c.cost_type !== "IMPORT_VAT");
  // With no charge allocated the "landed cost" is the purchase price again: a figure nobody should quote.
  const nothingAllocated = Number(report.totals.allocated) === 0;
  const estimated = Number(report.totals.estimated ?? 0);
  const unallocated = Number(report.totals.unallocated ?? 0);
  const notices = [
    leftOut > held && !nothingAllocated ? tw("total", { count: leftOut - held }) : null,
    held > 0 ? tw("held", { count: held, ...heldParams(report.held_orders) }) : null,
    // Lines whose order has no exchange rate: their value, and every total built on it, is a dash.
    report.fob_missing_lines ? tv("total", { count: report.fob_missing_lines }) : null,
    unallocated > 0 ? t("unallocated", { amount: eur(unallocated) }) : null,
  ].filter(Boolean);
  const approx = (when: boolean) => (when ? <span title={t("estimate")} className="font-normal text-slate-500">≈ </span> : null);

  return (
    <article className={sheet}>
      <header className={sheetHeader}>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t(header.subjectType === "container" ? "container" : "order")} {header.subjectLabel}</h1>
          {header.shipmentReference ? <p className="mt-1 text-base text-slate-600">{t("shipment", { reference: header.shipmentReference })}</p> : null}
        </div>
        <div className="text-base sm:text-right">
          <p className="font-semibold">{header.issuer}</p>
          <p className="text-slate-600">{t("computedOn", { date: dateShort(header.generatedAt, locale) })}</p>
          {header.sampleData ? <p className="text-slate-600">{t("sample")}</p> : null}
          {header.expiresAt ? <p className="text-sm text-slate-600">{t("validUntil", { date: dateShort(header.expiresAt, locale) })}</p> : null}
        </div>
      </header>

      <section className={`${section} print:break-inside-avoid`} aria-label={t("landed")}>
        {notices.map((n) => <p key={n} className="mb-4 rounded-md bg-amber-100 px-4 py-3 text-base text-amber-950">{n}</p>)}
        <div className={band}>
          <div>
            <p className={bandFigure}>{nothingAllocated ? "—" : eur(report.totals.landed)}</p>
            <p className="mt-3 text-lg text-slate-200">{nothingAllocated ? t(fees.length ? "feesWaiting" : "noFees") : t("landedFor", { bought: eur(goods) })}</p>
            {coefficient != null && !nothingAllocated ? <p className="mt-6 text-lg">{t("coefficient", { value: ratio(coefficient, locale) })}</p> : null}
          </div>
          {estimated > 0 ? <div className="md:self-center"><p className="text-2xl font-semibold figure-proportional">{eur(estimated)}</p><p className="text-base text-slate-300">{t("estimated")}</p></div> : null}
        </div>
      </section>

      <section className={section} aria-labelledby="sheet-articles">
        <h2 id="sheet-articles" className={h2}>{t("perSku")}</h2>
        <ScrollRegion label={t("perSku")}>
          <table className={table}>
            <thead className={thead}>
              <tr>
                <th className={thc}>{t("th.article")}</th>
                <th className={`${thc} ${wide} text-right`}>{t("th.bought")}</th>
                <th className={`${thc} ${wide} text-right`}>{t("th.fees")}</th>
                <th className={`${thc} text-right`}>{t("th.cost")}</th>
                <th className={`${thc} ${wide} text-right`}>{t("th.coef")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.lines.map((l) => {
                const q = Number(l.quantity);
                const bought = q > 0 && l.fob !== null ? Number(l.fob) / q : null;
                const cost = l.without_charge || l.unit_landed_cost === null ? null : Number(l.unit_landed_cost);
                return (
                  <tr key={l.load_id} className="print:break-inside-avoid">
                    <td className={tdc}>
                      <span className="font-medium">{l.description || l.sku || "—"}</span>
                      <span className="block text-sm text-slate-600">{[t("received", { quantity: qty(l.quantity, locale) }), l.description ? l.sku : null, header.subjectType === "purchase_order" ? l.container_number : l.po_number].filter(Boolean).join(" · ")}</span>
                      {l.fob_missing ? <span className="block text-sm text-amber-800">{tv("line")}</span> : null}
                      {l.without_charge ? <span className="block text-sm text-slate-600">{l.charges_held ? tw("heldBox", heldParams(l.held_orders)) : tw("box")}</span> : null}
                    </td>
                    <td className={`${num} ${wide} text-slate-600`}>{eur(bought)}</td>
                    <td className={`${num} ${wide} text-slate-600`}>{bought === null || cost === null ? "—" : eur((Math.round(cost * 100) - Math.round(bought * 100)) / 100)}</td>
                    <td className={`${num} font-semibold`}>{approx(cost !== null && Number(l.estimated) > 0)}{eur(cost)}</td>
                    <td className={`${num} ${wide} text-slate-600`}>{!l.without_charge && Number(l.fob) > 0 ? ratio(Number(l.landed) / Number(l.fob), locale) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ScrollRegion>
      </section>

      {fees.length ? (
        <section className={section} aria-labelledby="sheet-fees">
          <h2 id="sheet-fees" className={h2}>{t("costs")}</h2>
          <ScrollRegion label={t("costs")}>
            <table className={table}>
              <thead className={thead}>
                <tr>
                  <th className={thc}>{t("th.fee")}</th>
                  {header.redacted ? null : <th className={`${thc} ${wide}`}>{t("th.source")}</th>}
                  <th className={`${thc} text-right`}>{t("th.amount")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fees.map((c) => (
                  <tr key={c.id} className="print:break-inside-avoid">
                    <td className={`${tdc} font-medium`}>{tt.has(c.cost_type) ? tt(c.cost_type) : c.cost_type}</td>
                    {header.redacted ? null : <td className={`${tdc} ${wide} text-slate-600`}>{c.status === "ESTIMATE" ? t("estimate") : [[c.vendor, c.invoice_number].filter(Boolean).join(" "), dateShort(c.cost_date, locale)].filter(Boolean).join(", ")}</td>}
                    <td className={num}>{approx(c.status === "ESTIMATE")}{eur(c.amount_base)}{c.currency !== cur && c.fx_rate ? <span className="block text-sm text-slate-600">{t("foreign", { amount: money(c.amount, c.currency, locale), rate: rate(c.fx_rate, locale) })}</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollRegion>
        </section>
      ) : null}

      <footer className={sheetFooter}>
        <span>{t("footer")}</span>
        <Logo className="h-4" />
      </footer>
    </article>
  );
}
