"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, TriangleAlert, X } from "lucide-react";
import { textLink } from "@/features/marketing/styles";
import { COST_TYPES, type CostType } from "@/lib/domain";
import { dateShort, money } from "@/lib/format";
import { blankCharge, cents, CURRENCIES, isUncounted, sumOf, toAmount, type Charge, type Invoice, type TradeCurrency } from "./model";

export const field = "w-full min-w-0 rounded-sm bg-slate-100 px-3 py-2.5 text-base outline-none hover:bg-slate-200/70 focus:ring-2 focus:ring-blue-600 aria-invalid:ring-2 aria-invalid:ring-red-600";

/** What was read, to be looked at and not filled in: the fields only appear when something is to be corrected. */
export default function Charges({ invoice, onChange, onRemove }: { invoice: Invoice; onChange: (next: Invoice) => void; onRemove: () => void }) {
  const t = useTranslations("arrival.charges");
  const types = useTranslations("domain.costType");
  const locale = useLocale();
  const [editing, setEditing] = useState(invoice.reading === null);
  const { reading, charges, expected } = invoice;
  const sum = sumOf(charges);
  const gap = expected === null || sum === null ? null : expected - sum;
  const currency = charges[0]?.currency ?? "EUR";
  const say = (amount: string, c: Charge) => money(toAmount(amount), c.currency, locale);
  const change = (key: string, to: Partial<Charge>) => onChange({ ...invoice, charges: charges.map((c) => (c.key === key ? { ...c, ...to } : c)) });
  const name = [reading?.vendor, reading?.invoice_number].filter(Boolean).join(", ") || invoice.file?.name || t("typed");

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <h3 className="min-w-0 text-lg font-medium [overflow-wrap:anywhere]">{name}</h3>
        <button type="button" onClick={onRemove} className="-m-2 p-2 text-slate-600 hover:text-red-700"><X className="h-5 w-5" aria-hidden /><span className="sr-only">{t("removeInvoice", { name })}</span></button>
      </div>
      {editing ? (
        <label className="mt-2 flex items-center gap-3 whitespace-nowrap text-base text-slate-700">{t("date")}
          <input type="date" value={invoice.date} onChange={(e) => onChange({ ...invoice, date: e.target.value })} className={`${field} w-auto`} />
        </label>
      ) : (
        <p className="text-base text-slate-700">{invoice.date ? dateShort(invoice.date, locale) : t("noDate")}</p>
      )}
      <ul className={editing ? "mt-3 space-y-4 sm:space-y-2" : "mt-2"}>
        {charges.map((c) =>
          editing ? (
            <li key={c.key} className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] gap-2 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_5.5rem_auto]">
              <select aria-label={t("type")} value={c.cost_type} onChange={(e) => change(c.key, { cost_type: e.target.value as CostType })} className={`${field} col-span-3 sm:col-span-1`}>
                {COST_TYPES.map((type) => <option key={type} value={type}>{types(type)}</option>)}
              </select>
              <input aria-label={t("amountOf", { type: types(c.cost_type) })} inputMode="decimal" autoComplete="off" value={c.amount} aria-invalid={c.amount.trim() !== "" && toAmount(c.amount) === null} onChange={(e) => change(c.key, { amount: e.target.value })} className={`${field} text-right tabular-nums`} />
              <select aria-label={t("currency")} value={c.currency} onChange={(e) => change(c.key, { currency: e.target.value as TradeCurrency })} className={field}>
                {CURRENCIES.map((code) => <option key={code}>{code}</option>)}
              </select>
              <button type="button" onClick={() => onChange({ ...invoice, charges: charges.filter((x) => x.key !== c.key) })} className="p-2 text-slate-600 hover:text-red-700"><X className="h-5 w-5" aria-hidden /><span className="sr-only">{t("remove", { type: types(c.cost_type) })}</span></button>
            </li>
          ) : (
            <li key={c.key} className="flex items-baseline justify-between gap-6 py-1 text-lg">
              <span className="min-w-0 truncate" title={c.description}>{types(c.cost_type)}</span>
              <span className="shrink-0 tabular-nums">{say(c.amount, c)}</span>
            </li>
          ),
        )}
      </ul>
      {sum !== null && sum !== 0 ? <p className="mt-2 flex justify-between gap-6 text-lg font-semibold"><span>{t("total")}</span><span className="tabular-nums">{money(sum / 100, currency, locale)}</span></p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-base">
        {gap === 0 ? (
          <span className="inline-flex items-center gap-2 text-emerald-800"><Check className="h-5 w-5" aria-hidden />{t("found")}</span>
        ) : gap !== null ? (
          <span className="inline-flex items-start gap-2 text-amber-900"><TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />{t(gap > 0 ? "missing" : "extra", { amount: money(Math.abs(gap) / 100, currency, locale) })}</span>
        ) : isUncounted(invoice) ? (
          <span className="inline-flex items-start gap-2 text-amber-900"><TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />{t("uncounted")}</span>
        ) : reading ? (
          <span className="inline-flex items-start gap-2 text-amber-900"><TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />{t("unverified")}</span>
        ) : null}
        {gap !== null && gap > 0 ? (
          <button type="button" className={textLink} onClick={() => onChange({ ...invoice, charges: [...charges, blankCharge({ amount: (gap / 100).toFixed(2), currency })] })}>{t("addMissing")}</button>
        ) : null}
        {editing ? <button type="button" className={textLink} onClick={() => onChange({ ...invoice, charges: [...charges, blankCharge({ currency })] })}>{t("add")}</button> : null}
        {reading || charges.some((c) => cents(c.amount)) ? <button type="button" className={textLink} onClick={() => setEditing(!editing)}>{editing ? t("done") : t("edit")}</button> : null}
      </div>
    </div>
  );
}
