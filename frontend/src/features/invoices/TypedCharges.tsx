"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { input } from "@/components/layout/AppShell";
import { CURRENCIES, type TradeCurrency } from "@/features/arrival/model";
import { AmountInput, amountOf, ASKS, TargetSelect, TypeSelect, type TargetValue } from "@/features/invoices/fields";
import { hasTargets, type Targets, type TypedCharge, type TypedHeader } from "@/features/invoices/lines";
import type { InvoiceResponse } from "@/lib/api/client";
import type { CostType } from "@/lib/domain";
import { money } from "@/lib/format";

type Row = { key: string; type: CostType | ""; amount: string };
const blank = (): Row => ({ key: crypto.randomUUID(), type: "", amount: "" });
const isBlank = (r: Row) => !r.type && !r.amount.trim();

/**
 * A document nobody could read, typed by the person who has it in front of them: whose it is, the
 * container and the currency once, then a type and an amount a line. The date is asked for: it is the
 * costs' month and their exchange rate. `footer` holds what else can be done with the document.
 */
export default function TypedCharges({ invoice, scan, targets, busy, onSubmit, footer }: { invoice: InvoiceResponse; scan: boolean; targets: Targets; busy: boolean; onSubmit: (header: TypedHeader, charges: TypedCharge[]) => void; footer: (hasTarget: boolean) => React.ReactNode }) {
  const t = useTranslations("invoices.detail");
  const tl = useTranslations("invoices.line");
  const th = useTranslations("invoices.header");
  const locale = useLocale();
  const form = useRef<HTMLFormElement>(null);
  const [target, setTarget] = useState<TargetValue | null>(invoice.default_container_id ? { scope: "CONTAINER", target_id: invoice.default_container_id } : null);
  const [vendor, setVendor] = useState(invoice.vendor ?? "");
  const [number, setNumber] = useState(invoice.invoice_number ?? "");
  const [date, setDate] = useState(invoice.invoice_date ?? "");
  const [currency, setCurrency] = useState<TradeCurrency>("EUR");
  const [rows, setRows] = useState<Row[]>(() => [blank()]);
  const [added, setAdded] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const change = (key: string, to: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...to } : r)));
  // A line opened and left empty is not a charge; the first one is what is asked for.
  // A year being typed goes through 0002 and 0020 first.
  const dated = date >= "2000";
  const typed = rows.filter((r, i) => i === 0 || !isBlank(r));
  const priced = typed.filter((r) => amountOf(r.amount));

  const submit = () => {
    setTried(true);
    const missing = form.current?.querySelector<HTMLElement>('[data-missing="true"]');
    if (missing || !target) return missing?.focus();
    onSubmit({
      ...(vendor.trim() !== (invoice.vendor ?? "") ? { vendor: vendor.trim() } : {}),
      ...(number.trim() !== (invoice.invoice_number ?? "") ? { invoice_number: number.trim() } : {}),
      ...(date !== invoice.invoice_date ? { invoice_date: date } : {}),
    }, typed.map((r) => ({ description: "", amount: amountOf(r.amount)!, currency, cost_type: r.type as CostType, ...target, accepted: true })));
  };

  const why = <p className="text-lg">{t(scan ? "typeScan" : "typeUnread")}</p>;
  // Nothing to put them on yet: the arrival is where they are typed, with its container.
  if (!hasTargets(targets)) return <><div className="p-5">{why}</div>{footer(false)}</>;
  return (
    <form ref={form} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="p-5">
        {why}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_8.5rem_9.5rem]">
          <input aria-label={th("vendor")} placeholder={th("vendor")} value={vendor} disabled={busy} maxLength={200} autoComplete="off" onChange={(e) => setVendor(e.target.value)} className={`${input} !px-2 max-sm:col-span-2`} />
          <input aria-label={th("number")} placeholder={th("number")} value={number} disabled={busy} maxLength={64} autoComplete="off" onChange={(e) => setNumber(e.target.value)} className={`${input} !px-2`} />
          <input type="date" aria-label={th("date")} title={th("date")} value={date} disabled={busy} data-missing={!dated || undefined} aria-invalid={(tried && !dated) || undefined} onChange={(e) => setDate(e.target.value)} className={`${input} !px-2 ${tried && !dated ? ASKS : ""}`} />
        </div>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_5rem] gap-2">
          <TargetSelect targets={targets} value={target} quiet={!tried} disabled={busy} onChange={setTarget} />
          <select aria-label={tl("currency")} value={currency} disabled={busy} onChange={(e) => setCurrency(e.target.value as TradeCurrency)} className={`${input} !px-2`}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        <ul className="mt-4 space-y-4 sm:space-y-2">
          {rows.map((r, i) => {
            const asked = i === 0 || !isBlank(r);
            return (
              <li key={r.key} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
                <TypeSelect value={r.type} missing={asked && !r.type} quiet={!tried} autoFocus={r.key === added} disabled={busy} onChange={(type) => change(r.key, { type })} />
                <AmountInput value={r.amount} disabled={busy} missing={asked && amountOf(r.amount) === null} quiet={!tried} onChange={(amount) => change(r.key, { amount })} />
              </li>
            );
          })}
        </ul>
        <button type="button" disabled={busy} onClick={() => { const next = blank(); setAdded(next.key); setRows((all) => [...all, next]); }} className="mt-3 text-base text-blue-700 underline underline-offset-2 hover:no-underline">{t("addLine")}</button>
        {priced.length > 1 ? <p className="mt-3 flex justify-between gap-6 text-lg font-semibold"><span>{t("sum")}</span><span className="tabular-nums">{money(priced.reduce((cents, r) => cents + Math.round(Number(amountOf(r.amount)) * 100), 0) / 100, currency, locale)}</span></p> : null}
      </div>
      {footer(target !== null)}
    </form>
  );
}
