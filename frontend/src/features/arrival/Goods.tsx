"use client";

import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { textLink } from "@/features/marketing/styles";
import { field } from "./Charges";
import { badCells, blankGood, containersOf, CURRENCIES, GOOD_COLUMNS, isAmbiguous, isStarted, paste, type Draft, type GoodColumn, type TradeCurrency } from "./model";

const grid = "grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2rem]";

/** What the box held: typed, or pasted as a block from the spreadsheet it already sits in. */
export default function Goods({ draft, onChange }: { draft: Draft; onChange: (change: Partial<Draft>) => void }) {
  const t = useTranslations("arrival.goods");
  const { goods } = draft;
  const unclear = goods.flatMap((g) => [g.unit_price, g.sale_price]).find(isAmbiguous);
  const boxes = containersOf(draft).length;
  const set = (row: number, column: GoodColumn, value: string) => onChange({ goods: goods.map((g, i) => (i === row ? { ...g, [column]: value } : g)) });
  const onPaste = (row: number, column: GoodColumn) => (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData("text");
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    onChange({ goods: paste(goods, row, column, text) });
  };

  return (
    <section aria-labelledby="arrival-goods">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id="arrival-goods" className="font-display text-2xl">{t("title")}</h2>
        <label className="flex items-center gap-2 whitespace-nowrap text-base">{t("currency")}
          <select value={draft.currency} onChange={(e) => onChange({ currency: e.target.value as TradeCurrency })} className={`${field} w-auto`}>{CURRENCIES.map((code) => <option key={code}>{code}</option>)}</select>
        </label>
      </div>
      <p className="mt-2 text-base text-slate-700">{boxes > 1 ? t("several", { count: boxes }) : t("paste")}</p>
      <div className={`${grid} mt-5 hidden text-base text-slate-700 sm:grid`} aria-hidden>
        {GOOD_COLUMNS.map((c) => <span key={c} className={c === "label" ? "" : "text-right"}>{t(c)}</span>)}
      </div>
      <ul className="mt-2 space-y-6 sm:space-y-2">
        {goods.map((good, row) => {
          // Told once the line is being filled in, not while its first cell is still being typed.
          const bad = good.quantity.trim() && good.unit_price.trim() ? badCells(good) : badCells(good).filter((c) => good[c].trim());
          return (
            <li key={good.key} className={`${grid} relative`}>
              {GOOD_COLUMNS.map((c) => (
                <label key={c} className={c === "label" ? "col-span-2 sm:col-span-1" : ""}>
                  <span className="mb-1 block text-base text-slate-700 sm:sr-only">{t(c)}</span>
                  <input value={good[c]} autoComplete="off" inputMode={c === "label" ? undefined : "decimal"} maxLength={c === "label" ? 200 : 20} aria-invalid={bad.includes(c)} onChange={(e) => set(row, c, e.target.value)} onPaste={onPaste(row, c)} className={`${field} ${c === "label" ? "" : "text-right tabular-nums"}`} />
                </label>
              ))}
              <button type="button" disabled={goods.length === 1 && !isStarted(good)} onClick={() => onChange({ goods: goods.length > 1 ? goods.filter((_, i) => i !== row) : [blankGood()] })} className="absolute -top-1 right-0 p-1.5 text-slate-600 hover:text-red-700 disabled:invisible sm:static sm:justify-self-center">
                <X className="h-5 w-5" aria-hidden /><span className="sr-only">{t("remove", { label: good.label || t("unnamed", { n: row + 1 }) })}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {unclear ? <p role="alert" className="mt-3 text-base text-amber-900">{t("unclear", { typed: unclear, thousands: unclear.replace(/[.,]/, ""), decimal: `${unclear}0` })}</p> : null}
      <button type="button" onClick={() => onChange({ goods: [...goods, blankGood()] })} className={`${textLink} mt-4`}>{t("add")}</button>
    </section>
  );
}
