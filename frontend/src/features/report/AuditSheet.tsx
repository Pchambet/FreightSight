import Link from "@/components/ui/AppLink";
import { getTranslations } from "next-intl/server";
import ScrollRegion from "@/components/shared/ScrollRegion";
import { monthTitle } from "@/features/overview/period";
import { WithoutChargeLine } from "@/features/report/WithoutCharge";
import type { Schemas } from "@/lib/api/client";
import { dateShort, money, qty } from "@/lib/format";

type Audit = Schemas["AuditReport"];
type Finding = Schemas["AuditFinding"];

export type AuditHeader = {
  issuer: string;
  generatedAt: string;
  expiresAt?: string | null;
  sampleData?: boolean;
  /** The sender left vendors and invoice numbers out: the snapshot does not hold them. */
  redacted?: boolean;
  /** In the application a container is a link; in a document that leaves it, a number. */
  linkContainers?: boolean;
};

/**
 * The audit of a period, as a document a CFO puts in front of the owner — and the deliverable of the
 * paid audit offer. It is ordered by what makes a decision, not by what is easy to compute: the money
 * first (what pricing on the purchase price hides, what to have the providers justify, what the
 * delays cost), then the proof of it, then how the figures were made and how complete they are.
 *
 * Every amount is a field of the API, never a sum made here: the headline figures are, on the API
 * side, tested to be the sums of their sections. And one rule governs the wording: a finding is never
 * an accusation nor a promised saving. "Établi" is a measured fact; "à vérifier" is a question.
 */
export default async function AuditSheet({ audit, header, locale }: { audit: Audit; header: AuditHeader; locale: "fr" | "en" }) {
  const [t, tf, tc, tt, tfx, terr, tv] = await Promise.all([
    getTranslations({ locale, namespace: "costAudit.sheet" }),
    getTranslations({ locale, namespace: "domain.finding" }),
    getTranslations({ locale, namespace: "domain.confidence" }),
    getTranslations({ locale, namespace: "domain.costType" }),
    getTranslations({ locale, namespace: "domain.fxSource" }),
    getTranslations({ locale, namespace: "errors" }),
    getTranslations({ locale, namespace: "fobMissing" }),
  ]);
  const cur = audit.base_currency;
  const eur = (v: string | number | null | undefined) => money(v, cur, locale);
  const ratio = (v: string | null | undefined) =>
    v === null || v === undefined ? "—" : new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v));
  const points = (v: string) => new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(v));
  // Percentages come with one decimal from the API: shown with one, never with a precision it did not compute.
  const pct1 = (v: string) => `${points(v)} %`;
  /** "+8 600,00 €" / "−2 300,00 €": a gap always wears its sign. Formatting only. */
  const signed = (v: string | null | undefined, currency = cur) => {
    const n = Number(v ?? 0);
    return `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(Math.abs(n), currency, locale)}`;
  };
  /** A threshold as a person writes it: "2 %", "1,5", not "2,0 %". */
  const plain = (v: string | number) => new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { maximumFractionDigits: 2 }).format(Number(v));
  /** Cost type labels inside a sentence: lower-cased, except an acronym ("TVA", "THC") that starts one. */
  const types = (list: string[]) =>
    list
      .map((k) => (tt.has(k) ? tt(k) : k))
      .map((l) => (l.length > 1 && l[1] === l[1].toLowerCase() ? l[0].toLowerCase() + l.slice(1) : l))
      .join(", ");
  const rules = audit.rules;
  const h = audit.headline;
  // Which findings a claim can be made about is the API's call (`recoverable`), not a list kept here.
  const claims = audit.findings.filter((f) => f.recoverable);
  const quality = audit.findings.filter((f) => !f.recoverable);
  const avoided = audit.demurrage.some((d) => d.avoided != null);
  const unrated = audit.demurrage.some((d) => d.rule_code === "DND_AVOIDED_NO_RATE");
  // Where the rates of the costs in another currency come from; those in the company's own need none.
  const foreign = Object.entries((audit.completeness.fx_sources ?? {}) as Record<string, number>).filter(([source]) => source !== "same");
  const priced = audit.margins.some((m) => m.sale_price !== null && m.sale_price !== undefined);
  const assumed = audit.assumed_coefficient ?? null;
  const above = (coefficient: string | null | undefined) => assumed !== null && coefficient !== null && coefficient !== undefined && Number(coefficient) > Number(assumed);
  const c = audit.completeness;
  // The document opens on one amount: what the usual coefficient left out, or, while none is known, what the
  // purchase price alone does not say.
  const gap = assumed === null || audit.coefficient === null ? null : (h.gap_vs_assumed ?? null);
  const main = gap !== null
    ? { figure: money(Math.abs(Number(gap)), cur, locale), says: t(Number(gap) > 0 ? "essentials.gapUncovered" : "essentials.gapCovered"), coefficients: t("essentials.coefficients", { assumed: ratio(assumed), real: ratio(audit.coefficient) }) }
    : h.priced_skus > 0
      ? { figure: eur(h.margin_overstated), says: t("essentials.margin", { unpriced: h.unpriced_skus }), coefficients: t("essentials.coefficientOnly", { real: ratio(audit.coefficient) }) }
      : { figure: ratio(audit.coefficient), says: t("essentials.coefficient"), coefficients: null };
  const thc = "px-3 py-2.5 text-left text-sm font-medium text-slate-600 first:pl-0 last:pr-0";
  const tdc = "px-3 py-3 align-top first:pl-0 last:pr-0 print:py-2";
  const num = `${tdc} whitespace-nowrap text-right tabular-nums`;
  // What a phone has no room for: the columns that explain, never the ones that conclude.
  const wide = "max-sm:hidden print:table-cell";
  const section = "px-6 pb-10 sm:px-10 print:px-0 print:pb-8";
  const h2 = "mb-3 text-xl font-semibold text-slate-900";
  const table = "min-w-full text-base print:text-sm";
  const thead = "border-b border-slate-200";

  const box = (f: Finding) => {
    if (!f.container_number) return null;
    return header.linkContainers && f.container_id ? (
      <Link href={`/container/${f.container_id}`} className="text-blue-700 hover:underline">{f.container_number}</Link>
    ) : (
      <span>{f.container_number}</span>
    );
  };

  /** The rule's own figures, in a sentence: what was compared with what. */
  const because = (f: Finding): string | null => {
    const p = (f.params ?? {}) as Record<string, string>;
    const lines = [p.skus, p.po_numbers].filter(Boolean).join(" · ");
    switch (f.code) {
      case "DUPLICATE_CHARGE":
        return p.first_invoice || p.first_vendor
          ? t(p.same_vendor === "true" ? "because.duplicateSameVendor" : "because.duplicate", { vendor: p.first_vendor || "—", invoice: p.first_invoice || "—", amount: eur(p.first_amount) })
          : t("because.duplicateRedacted", { amount: eur(p.first_amount) });
      case "DOUBLE_ENTRY": {
        // Not a forwarder billing twice: the company's own books hold one invoice twice, under two
        // spellings. Only an established pair (the same line, named on both sides) is told to delete
        // an entry; « à vérifier » — a box and its B/L, two currencies, a missing forwarder — may be two
        // true lines of one invoice, and the sentence says to check before deleting anything.
        const sure = f.confidence === "sure";
        return p.first_invoice || p.first_vendor
          ? t(sure ? "because.doubleEntry" : "because.doubleEntryToCheck", { vendor: p.first_vendor || "—", invoice: p.first_invoice || "—", amount: eur(p.first_amount) })
          : t(sure ? "because.doubleEntryRedacted" : "because.doubleEntryToCheckRedacted", { amount: eur(p.first_amount) });
      }
      case "ABOVE_QUOTE": {
        // An estimate and an invoice in two currencies are compared in euros at each document's own
        // rate: the gap mixes price and exchange, which is why the rule only says "to check".
        if (f.confidence === "to_check") return t("because.aboveQuoteMixed", { quoted: eur(p.quoted), invoiced: eur(p.invoiced), share: points(p.share_pct ?? "0") });
        const currency = p.currency || cur;
        const base = t("because.aboveQuote", { quoted: money(p.quoted, currency, locale), invoiced: money(p.invoiced, currency, locale), share: points(p.share_pct ?? "0"), amount: eur(f.amount) });
        const fx = Number(p.fx_effect ?? 0);
        // The exchange rate's part of the gap in euros is the rate's, not the provider's: said apart.
        return fx > 0 ? `${base} ${t("because.fxAdded", { fx: eur(fx) })}` : fx < 0 ? `${base} ${t("because.fxRemoved", { fx: eur(-fx) })}` : base;
      }
      case "OUTLIER_CHARGE":
        return t(p.size ? "because.outlierSized" : "because.outlier", { amount: eur(p.amount), median: eur(p.median), ratio: points(p.ratio ?? "0"), basis: f.basis ?? 0, route: p.route ?? "—", size: p.size ?? "" });
      case "ESTIMATE_NEVER_INVOICED":
        return t("because.stale", { days: Number(p.days ?? 0), date: dateShort(p.landed_on, locale), asOf: dateShort(audit.as_of, locale) });
      case "UNALLOCATED_COST": {
        const reason = p.reason && terr.has(p.reason) ? terr(p.reason) : t("because.unallocated");
        return lines ? `${reason} (${lines})` : reason;
      }
      case "DUTY_RATE_MISSING":
        return t("because.dutyRate", { lines: Number(p.lines ?? 0), which: lines || "—" });
      default:
        return null;
    }
  };

  const findingRow = (f: Finding, i: number) => (
    <li key={`${f.code}-${f.cost_ids.join("-")}-${i}`} className="py-4 print:break-inside-avoid">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-lg font-medium text-slate-900">{tf.has(f.code) ? tf(f.code) : f.code}</span>
        <span className={`shrink-0 rounded px-2 py-0.5 text-sm font-medium ${f.confidence === "sure" ? "bg-slate-900 text-white" : "bg-amber-100 text-amber-950"}`}>{tc.has(f.confidence) ? tc(f.confidence) : f.confidence}</span>
        <span className="ml-auto text-lg font-semibold tabular-nums text-slate-900">{eur(f.amount)}</span>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 text-sm text-slate-600">
        {box(f)}
        {f.cost_type ? <span>{tt.has(f.cost_type) ? tt(f.cost_type) : f.cost_type}</span> : null}
        {!header.redacted && (f.vendor || f.invoice_number) ? <span className="text-slate-500">{[f.vendor, f.invoice_number].filter(Boolean).join(" · ")}</span> : null}
      </div>
      {because(f) ? <p className="mt-1 text-base text-slate-700 print:text-sm">{because(f)}</p> : null}
    </li>
  );

  const asides = ([["claims", h.recoverable_sure], ["toCheck", h.recoverable_to_check], ["demurrage", h.demurrage_paid]] as const).filter(([, amount]) => Number(amount) > 0);
  const method = (
    <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
      {/* A rule is said only by the documents computed with it: links created before a rule
          existed carry no flag for it, and keep the sentences of their day. */}
      <li>{rules.duty_explained_pct != null ? t("method.allocationDuty", { pct: plain(rules.duty_explained_pct) }) : t("method.allocation")}</li>
      <li>{t("method.duplicate", { tolerance: plain(rules.duplicate_tolerance_pct), never: types(rules.never_duplicate) })}</li>
      {rules.same_invoice_never_duplicate ? <li>{t("method.sameInvoice")}</li> : null}
      <li>{t("method.aboveQuote", { pct: plain(rules.above_quote_min_pct), amount: eur(rules.above_quote_min_amount) })}</li>
      <li>
        {t("method.outlier", { ratio: plain(rules.outlier_ratio), excess: eur(rules.outlier_min_excess), basis: rules.outlier_min_basis, days: rules.outlier_lookback_days, freight: rules.freight_window_days, notCompared: types(rules.not_compared) })}
        {rules.outlier_needs_route_and_size ? ` ${t("method.outlierUnknown")}` : null}
      </li>
      <li>{t("method.stale", { days: rules.estimate_stale_after_days })}</li>
      {rules.demurrage_by_arrival ? <li>{t("method.demurrageByArrival")}</li> : null}
      <li>{t("method.once")}</li>
    </ul>
  );

  return (
    <article className="mx-auto max-w-[60rem] bg-white text-slate-900 rounded-xl border border-slate-200 print:border-0 print:rounded-none print:max-w-none [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 px-6 pb-6 pt-8 sm:px-10 print:flex-nowrap print:px-0 print:pt-0">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
          <p className="mt-1 text-base text-slate-600">{t("period", { from: dateShort(audit.period_from, locale), to: dateShort(audit.period_to, locale) })}</p>
        </div>
        <div className="text-base sm:text-right">
          <p className="font-semibold">{header.issuer}</p>
          <p className="text-slate-600">{t("computedOn", { date: dateShort(audit.as_of ?? header.generatedAt, locale) })}</p>
          {header.sampleData ? <p className="text-slate-600">{t("sample")}</p> : null}
          {header.expiresAt ? <p className="text-sm text-slate-600">{t("validUntil", { date: dateShort(header.expiresAt, locale) })}</p> : null}
        </div>
      </header>

      {audit.completeness.containers === 0 ? (
        <section className="px-6 py-14 text-center">
          <h2 className="text-xl font-semibold text-slate-900">{t("empty.title")}</h2>
          <p className="mt-2 text-base text-slate-600">{t("empty.body")}</p>
        </section>
      ) : (
        <>
          {/* 1 · The money, on the first page: the rest of the document is its proof. */}
          <section className={`${section} print:break-inside-avoid`} aria-label={t("essentials.title")}>
            {/* Lines whose order has no exchange rate: the coefficient and the margins built on their
                value are dashes, and the document says why. A document sent before this has no count. */}
            {audit.completeness.fob_missing_lines ? <p className="mb-4 rounded-md bg-amber-100 px-4 py-3 text-base text-amber-950">{tv("total", { count: audit.completeness.fob_missing_lines })}</p> : null}
            <div className="grid gap-x-12 gap-y-8 rounded-xl bg-navy-900 p-6 text-white sm:p-8 md:grid-cols-[minmax(0,1fr)_auto] print:grid-cols-[minmax(0,1fr)_auto] print:p-6">
              <div>
                <p className="text-[clamp(2rem,10vw,3.75rem)] font-semibold print:text-4xl leading-none figure-proportional">{main.figure}</p>
                <p className="mt-3 text-lg text-slate-200">{main.says}</p>
                {audit.coefficient !== null && main.coefficients ? <p className="mt-6 text-lg">{main.coefficients}</p> : null}
              </div>
              {/* Nothing to have justified, nothing paid late: nothing is said, rather than three zeros. */}
              {asides.length ? (
                <dl className="space-y-5 md:min-w-56 md:self-center">
                  {asides.map(([what, amount]) => <div key={what} className="flex flex-col-reverse"><dt className="text-base text-slate-300">{t(`essentials.${what}`)}</dt><dd className="text-2xl font-semibold figure-proportional">{eur(amount)}</dd></div>)}
                </dl>
              ) : null}
            </div>
          </section>

          {/* 2 · The margin, per SKU, in euros over the period's volume. The table's scroll region is
              named apart from the section, so a screen reader's list of landmarks tells them apart. */}
          <section className={section} aria-labelledby="audit-margins">
            <h2 id="audit-margins" className={h2}>{t("margins.title")}</h2>
            {audit.margins.length === 0 ? (
              <p className="text-sm text-slate-600">{t("margins.none")}</p>
            ) : (
              <ScrollRegion label={t("table", { title: t("margins.title") })}>
                <table className={table}>
                  <thead className={thead}>
                    <tr>
                      <th className={thc}>{t("margins.th.sku")}</th>
                      <th className={`${thc} ${wide} text-right`}>{t("margins.th.unitFob")}</th>
                      <th className={`${thc} ${wide} text-right`}>{t("margins.th.unitLanded")}</th>
                      {priced ? <th className={`${thc} ${wide} text-right`}>{t("margins.th.salePrice")}</th> : null}
                      {priced ? <th className={`${thc} text-right`}>{t("margins.th.real")}</th> : null}
                      <th className={`${thc} text-right`}>{assumed === null ? t("margins.th.approach") : t("margins.th.gap", { assumed: ratio(assumed) })}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {audit.margins.map((m) => (
                      <tr key={m.sku} className="print:break-inside-avoid">
                        <td className={`${tdc} sm:min-w-44`}><span className="font-medium">{m.description || m.sku}</span><div className="text-sm text-slate-600">{t("margins.received", { quantity: qty(m.quantity, locale) })}{m.description && m.sku !== m.description ? <span className="max-sm:hidden"> · {m.sku}</span> : null}</div>{m.fob_missing ? <div className="text-sm text-amber-800">{tv("line")}</div> : null}<WithoutChargeLine of={m} /></td>
                        <td className={`${num} ${wide} text-slate-600`}>{eur(m.unit_fob)}</td>
                        <td className={`${num} ${wide} font-medium`}>{eur(m.unit_landed)}</td>
                        {priced ? <td className={`${num} ${wide} text-slate-600`}>{m.sale_price != null ? eur(m.sale_price) : "—"}</td> : null}
                        {priced ? <td className={`${num} font-medium ${Number(m.margin_real_pct ?? 0) < 0 ? "text-red-700" : ""}`}>{m.margin_real_pct != null ? pct1(m.margin_real_pct) : "—"}</td> : null}
                        {assumed === null ? <td className={`${num} font-medium`}>{eur(m.approach_costs)}</td> : <td className={`${num} font-medium ${Number(m.gap_vs_assumed ?? 0) > 0 ? "text-red-700" : "text-emerald-800"}`}>{m.gap_vs_assumed == null ? "—" : Number(m.gap_vs_assumed) > 0 ? eur(m.gap_vs_assumed) : signed(m.gap_vs_assumed)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollRegion>
            )}
          </section>

          {/* 3 · What to have the providers justify: facts first, then questions. */}
          <section className={section} aria-labelledby="audit-claims">
            <h2 id="audit-claims" className={h2}>{t("claims.title")}</h2>
            {claims.length === 0 ? <p className="text-base text-slate-600">{t("claims.none")}</p> : <ul className="divide-y divide-slate-100">{claims.map(findingRow)}</ul>}
          </section>

          {/* 4 · Demurrage and detention: what was paid, and what it weighed on every unit in the box. */}
          {audit.demurrage.length ? (
            <section className={section} aria-labelledby="audit-demurrage">
              <h2 id="audit-demurrage" className={h2}>{t("demurrage.title")}</h2>
              <ScrollRegion label={t("table", { title: t("demurrage.title") })}>
                <table className={table}>
                  <thead className={thead}>
                    <tr>
                      <th className={thc}>{t("demurrage.th.container")}</th>
                      <th className={`${thc} text-right`}>{t("demurrage.th.late")}</th>
                      <th className={`${thc} ${wide} text-right`}>{t("demurrage.th.perUnit")}</th>
                      {avoided ? <th className={`${thc} text-right`}>{t("demurrage.th.avoided")}</th> : null}
                      <th className={`${thc} text-right`}>{t("demurrage.th.paid")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {audit.demurrage.map((d) => (
                      <tr key={d.container_id} className="print:break-inside-avoid">
                        <td className={tdc}>{header.linkContainers ? <Link href={`/container/${d.container_id}`} className="text-blue-700 hover:underline">{d.container_number}</Link> : d.container_number}</td>
                        <td className={`${num} text-slate-600`}>{d.days_over != null && d.days_over > 0 ? t("demurrage.late", { days: d.days_over }) : "—"}</td>
                        <td className={`${num} ${wide} text-slate-600`}>{d.per_unit != null ? money(d.per_unit, cur, locale) : "—"}</td>
                        {avoided ? (
                          <td className={`${num} text-slate-600`}>
                            {d.avoided != null ? eur(d.avoided) : "—"}
                            {d.rule_code === "DND_AVOIDED_ESTIMATED" && d.days != null && d.daily_rate != null ? <div className="text-sm">{t("demurrage.avoidedHow", { days: d.days, rate: eur(d.daily_rate) })}</div> : null}
                          </td>
                        ) : null}
                        {/* A line can be here for what was avoided alone: nothing paid is a dash, not "0,00 € paid". */}
                        <td className={`${num} font-medium`}>{Number(d.paid) > 0 ? eur(d.paid) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollRegion>
              {avoided || unrated ? <p className="mt-2 text-sm text-slate-600">{[avoided ? t("demurrage.avoidedHint") : null, unrated ? t("demurrage.noRateCard") : null].filter(Boolean).join(" ")}</p> : null}
            </section>
          ) : null}

          {/* 5 · The landed cost ratio, where it comes from, against the one applied from memory. */}
          <section className={section} aria-labelledby="audit-coefficient">
            <h2 id="audit-coefficient" className={h2}>{t("coefficient.title")}</h2>
            {header.redacted ? <p className="mb-3 text-base text-slate-600">{t("coefficient.suppliersRemoved")}</p> : null}
            <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
              {([
                ["month", audit.coefficient_by_month],
                ["supplier", audit.coefficient_by_supplier],
              ] as const).filter(([, rows]) => rows.length > 0).map(([kind, rows]) => (
                <ScrollRegion key={kind} label={`${t("coefficient.title")} · ${t(`coefficient.th.${kind}`)}`} className="print:break-inside-avoid">
                  <table className={table}>
                    <thead className={thead}>
                      <tr>
                        <th className={thc}>{t(`coefficient.th.${kind}`)}</th>
                        <th className={`${thc} ${wide} text-right`}>{t("coefficient.th.fob")}</th>
                        <th className={`${thc} ${wide} text-right`}>{t("coefficient.th.landed")}</th>
                        <th className={`${thc} text-right`}>{t("coefficient.th.coef")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((r) => (
                        <tr key={r.key}>
                          <td className={tdc}>{kind === "month" ? (r.key === "unknown" ? t("coefficient.noDate") : monthTitle(r.key, locale)) : r.key === "unknown" ? t("coefficient.noSupplier") : r.label}{r.fob_missing ? <div className="text-sm text-amber-800">{tv("line")}</div> : null}<WithoutChargeLine of={r} /></td>
                          <td className={`${num} ${wide} text-slate-600`}>{eur(r.fob)}</td>
                          <td className={`${num} ${wide} text-slate-600`}>{eur(r.landed)}</td>
                          <td className={`${num} font-semibold ${above(r.coefficient) ? "text-red-700" : ""}`}>{above(r.coefficient) ? <span className="sr-only">{t("coefficient.above")} : </span> : null}{ratio(r.coefficient)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollRegion>
              ))}
            </div>
          </section>

          {/* 6 · How far the figures can be trusted: what is still estimated, what could not be placed. */}
          <section className={section} aria-labelledby="audit-quality">
            <h2 id="audit-quality" className={h2}>{t("quality.title")}</h2>
            <dl className="grid gap-x-10 gap-y-2 text-base sm:grid-cols-2 print:text-sm">
              {([
                ["containers", c.containers],
                ["landed", eur(c.landed)],
                ["estimated", Number(c.estimated) > 0 ? `${eur(c.estimated)}${c.estimated_share_pct != null ? ` (${pct1(c.estimated_share_pct)})` : ""}` : null],
                // A box whose charges are on file but held is not one "with no cost": counted apart.
                ["withoutCost", c.containers_without_cost - (c.containers_held ?? 0)],
                ["held", c.containers_held],
                ["toReview", c.invoices_to_review],
                ["notCompared", c.containers_not_compared],
                ["withoutDate", c.containers_without_date],
                ["fx", foreign.map(([source, count]) => t("quality.fxSource", { source: tfx.has(source) ? tfx(source) : source, count })).join(", ")],
              ] as const).filter(([, value]) => value).map(([what, value]) => <div key={what} className="flex justify-between gap-3"><dt className="text-slate-600">{t(`quality.${what}`)}</dt><dd className="text-right font-medium tabular-nums">{value}</dd></div>)}
            </dl>
            {quality.length > 0 ? (
              <>
                <h3 className="mt-6 text-lg font-medium text-slate-900">{t("quality.findings")}</h3>
                <ul className="divide-y divide-slate-100">{quality.map(findingRow)}</ul>
              </>
            ) : null}
            {/* Folded on a screen; whole on paper, where nobody can open it. */}
            <details className="mt-6 print:hidden">
              <summary className="cursor-pointer text-base font-medium text-blue-700 hover:underline">{t("method.title")}</summary>
              {method}
            </details>
            <div className="mt-6 hidden print:block"><h3 className="text-base font-medium">{t("method.title")}</h3>{method}</div>
          </section>
        </>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-6 py-5 text-sm text-slate-600 sm:px-10 print:px-0">
        <span>{t("footer")}</span>
        <span className="font-medium text-slate-700">FreightSight</span>
      </footer>
    </article>
  );
}
