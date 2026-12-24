"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { X } from "lucide-react";
import { toast } from "sonner";
import Estimated from "@/components/shared/Estimated";
import { isAmbiguous, toDecimal } from "@/features/arrival/model";
import { decimalDisplay, money, pct } from "@/lib/format";
import type { PriceRow } from "./rows";

/** "39.0000" is « 39,00 », and "0.1250" stays « 0,125 ». */
const typedPrice = (price: string | null, locale: string) => (price === null ? "" : decimalDisplay(price.replace(/(\.\d{2}\d*?)0+$/, "$1"), locale));

type Props = {
  rows: PriceRow[];
  currency: string;
  /** The first column: what it is headed by, and what it says of a row. */
  head?: React.ReactNode;
  name: (row: PriceRow) => React.ReactNode;
  /** `null` takes the price away. */
  set: (row: PriceRow, price: string | null) => void;
  apply: (row: PriceRow) => void;
  keep?: (row: PriceRow) => void;
};

/** Each article's real cost beside its price, and the price it should become: in the application and in the demo. */
export default function PriceTable({ rows, currency, head, name, set, apply, keep }: Props) {
  const t = useTranslations("overview.prices");
  const locale = useLocale();
  const say = (amount: string | null) => money(amount, currency, locale);
  // The last column is there once a price is advised, and stays once it is applied: the table does not move under the finger.
  const some = rows.some((r) => r.advised);
  const [advises, setAdvises] = useState(some);
  if (some && !advises) setAdvises(true);
  return (
    <table className="w-full text-base">
      <thead className="hidden border-b border-slate-200 text-sm text-slate-600 sm:table-header-group">
        <tr>
          <th scope="col" className="py-3 pl-5 pr-3 text-left font-medium">{head ?? t("article")}</th>
          <th scope="col" className="hidden px-3 py-3 text-right font-medium lg:table-cell">{t("bought")}</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">{t("cost")}</th>
          <th scope="col" className="px-3 py-3 text-right font-medium"><span className="pr-3">{t("price")}</span></th>
          <th scope="col" className="px-3 py-3 text-right font-medium last:pr-5">{t("margin_column")}</th>
          {advises ? <th scope="col" className="w-52 py-3 pl-3 pr-5 text-right font-medium">{some ? t("advised") : <span className="sr-only">{t("advised")}</span>}</th> : null}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r) => (
          <tr key={r.sku} className="sm:h-13 max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:items-center max-sm:gap-x-4 max-sm:px-5 max-sm:py-4 sm:hover:bg-slate-50">
            <td className="font-medium text-slate-900 [overflow-wrap:anywhere] max-sm:col-span-2 sm:pl-5 sm:pr-3">{name(r)}</td>
            <td className="hidden px-3 text-right tabular-nums text-slate-500 lg:table-cell">{say(r.bought)}</td>
            <td className="text-right tabular-nums max-sm:order-2 max-sm:text-sm max-sm:text-slate-600 sm:px-3">
              <span className="sm:hidden">{t("cost")} </span>
              {r.cost === null ? <span className="text-sm text-slate-600">{t(`waiting.${r.waiting ?? "charges"}`)}</span> : <><Estimated when={r.estimated} />{say(r.cost)}</>}
            </td>
            <td className="max-sm:order-1 max-sm:row-span-2 sm:px-3 sm:text-right">
              {r.foreign ? <span className="mr-2 text-sm text-slate-600">{r.foreign}</span> : null}
              <Price key={r.price} row={r} currency={r.foreign ?? currency} onSet={(price) => set(r, price)} />
            </td>
            <td className={`text-right tabular-nums max-sm:order-3 sm:px-3 sm:last:pr-5 ${Number(r.margin) < 0 ? "text-red-700" : "text-slate-900"}`}>
              {r.margin === null ? <span className="text-slate-400">—</span> : <><strong className="font-semibold">{say(r.margin)}</strong><span className="ml-2 inline-block w-12 text-sm">{pct(r.pct ?? "0", locale, 0)}</span></>}
            </td>
            {advises ? <td className={`text-right max-sm:order-4 max-sm:col-span-2 sm:pl-3 sm:pr-5 ${r.advised ? "max-sm:pt-3" : ""}`}>
              {r.advised ? (
                <span className="flex items-center justify-end gap-1 max-sm:flex-row-reverse">
                  {keep ? <button type="button" onClick={() => keep(r)} title={t("keep", { price: say(r.price) })} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><X className="h-4 w-4" aria-hidden /><span className="sr-only">{t("keepFor", { price: say(r.price), article: r.name })}</span></button> : null}
                  <button type="button" onClick={() => apply(r)} aria-label={t("apply", { price: say(r.advised), article: r.name })} className="rounded-md bg-blue-600 px-4 py-2 font-medium tabular-nums text-white transition-[background-color,transform] hover:bg-blue-700 active:translate-y-px max-sm:flex-1"><span className="sm:hidden">{t("setTo")} </span>{say(r.advised)}</button>
                </span>
              ) : null}
            </td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The price is a figure until one clicks it: Enter or leaving it saves, Escape gives it back, emptied it goes. */
function Price({ row, currency, onSet }: { row: PriceRow; currency: string; onSet: (price: string | null) => void }) {
  const t = useTranslations("overview.prices");
  const tg = useTranslations("arrival.goods");
  const locale = useLocale();
  const before = typedPrice(row.price, locale);
  const [typed, setTyped] = useState(before);
  const price = toDecimal(typed);
  const unclear = isAmbiguous(typed);
  const commit = () => {
    if (typed.trim() === before) return;
    if (typed.trim() === "") return onSet(null);
    if (unclear) return void toast.error(tg("unclear", { typed, thousands: typed.replace(/[.,]/, ""), decimal: `${typed}0` }));
    if (price === null || !(Number(price) > 0)) return setTyped(before);
    onSet(price);
  };
  return (
    <input
      value={typed}
      inputMode="decimal"
      autoComplete="off"
      maxLength={16}
      placeholder={t("addPrice")}
      aria-label={t("priceOf", { article: row.name, currency })}
      aria-invalid={typed.trim() !== "" && (price === null || unclear)}
      onChange={(e) => setTyped(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setTyped(before); }}
      className="w-28 rounded-md border border-slate-200 bg-white px-3 py-2 text-right tabular-nums outline-none transition-colors placeholder:text-blue-700 hover:border-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 aria-invalid:border-red-600"
    />
  );
}
