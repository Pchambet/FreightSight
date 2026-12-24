"use client";

import Link from "@/components/ui/AppLink";
import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Download, Search, X } from "lucide-react";
import { toast } from "sonner";
import { saveAssumedCoefficient, savePrice } from "@/features/actions";
import { isAmbiguous, toDecimal } from "@/features/arrival/model";
import { csv, download } from "@/features/arrival/spreadsheet";
import { skuHref } from "@/features/skus/href";
import { decimalDisplay, money, pct } from "@/lib/format";
import type { PriceRow } from "./rows";

const SHOWN = 12;
const cents = (amount: string | null) => Math.round(Number(amount ?? 0) * 100);
/** "39.0000" is « 39,00 », and "0.1250" stays « 0,125 ». */
const typedPrice = (price: string | null, locale: string) => (price === null ? "" : decimalDisplay(price.replace(/(\.\d{2}\d*?)0+$/, "$1"), locale));

type Change = Partial<PriceRow> & { sku: string };

/** The rows, and what a click does to one of them: seen at once, written behind. */
function usePrices(saved: PriceRow[], currency: string) {
  const t = useTranslations("overview.prices");
  const locale = useLocale();
  const [, start] = useTransition();
  // In the order the page opened with: a row that jumps away puts another button under the same finger.
  const [order] = useState(() => new Map(saved.map((r, i) => [r.sku, i])));
  const placed = useMemo(() => [...saved].sort((a, b) => (order.get(a.sku) ?? Infinity) - (order.get(b.sku) ?? Infinity)), [saved, order]);
  const [rows, change] = useOptimistic(placed, (all, next: Change) => all.map((r) => (r.sku === next.sku ? { ...r, ...next } : r)));
  const say = (amount: string | null) => money(amount, currency, locale);

  /** Undone by sending back the row as it was: its price, and what was meant by it. */
  const save = (row: PriceRow, to: Partial<PriceRow>, said: string | null) =>
    start(async () => {
      change({ sku: row.sku, ...to, advised: null, toRecover: "0" });
      const price = to.price === undefined ? row.price : to.price;
      const r = await savePrice({ sku: row.sku, price, currency: price === null ? null : row.foreign, cost: price === null || row.foreign ? null : row.cost });
      if (!r.ok) return void toast.error(r.error);
      if (said) toast.success(said, { action: { label: t("undo"), onClick: () => back(row) } });
    });
  const back = (row: PriceRow) =>
    start(async () => {
      change(row);
      const r = await savePrice({ sku: row.sku, price: row.price, currency: row.foreign, meant: row.meant });
      if (!r.ok) toast.error(r.error);
    });
  /** `null` takes the price away. */
  const set = (row: PriceRow, price: string | null) => {
    if (price === null) return save(row, { price, foreign: null, margin: null, pct: null }, t("removed", { article: row.name }));
    if (row.foreign || row.cost === null) return save(row, { price }, null);
    const left = cents(price) - cents(row.cost);
    save(row, { price, margin: (left / 100).toFixed(2), pct: ((left / cents(price)) * 100).toFixed(1) }, null);
  };
  const apply = (row: PriceRow) => save(row, { price: row.advised, margin: row.advisedMargin, pct: row.advisedPct }, t("applied", { article: row.name, price: say(row.advised) }));
  const keep = (row: PriceRow) => save(row, {}, t("kept", { article: row.name, price: say(row.price) }));

  return { rows, set, apply, keep };
}

/** One article's price, on its own page. */
export function OnePrice({ row, currency }: { row: PriceRow; currency: string }) {
  const { rows, ...act } = usePrices([row], currency);
  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><PriceTable rows={rows} currency={currency} {...act} alone /></div>;
}

type Props = { rows: PriceRow[]; margin: string | null; coefficient: string | null; currency: string; todo: React.ReactNode };

/**
 * What the margins are missing, then the price that gives it back on each article, one click away. The
 * figures are the server's; the screen only shows at once what the click will have changed.
 */
export default function PriceBoard({ rows: saved, margin, coefficient, currency, todo }: Props) {
  const t = useTranslations("overview.prices");
  const locale = useLocale();
  const { rows, ...act } = usePrices(saved, currency);
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const toRecover = rows.reduce((sum, r) => sum + cents(r.toRecover), 0);
  const needle = query.trim().toLocaleLowerCase(locale);
  const found = useMemo(() => rows.filter((r) => !needle || `${r.name} ${r.sku}`.toLocaleLowerCase(locale).includes(needle)), [rows, needle, locale]);
  const shown = all || needle ? found : found.slice(0, SHOWN);

  return (
    <>
      <section className="mb-8 grid gap-x-12 gap-y-8 rounded-xl bg-navy-900 p-6 text-white sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          {toRecover > 0 || margin !== null ? (
            <>
              <p className="font-display text-[clamp(2.75rem,9vw,4.5rem)] leading-none figure-proportional"><Figure cents={toRecover > 0 ? toRecover : cents(margin)} currency={currency} locale={locale} /></p>
              <p className="mt-3 text-lg text-slate-200">{t(toRecover > 0 ? "recover" : "margin")}</p>
            </>
          ) : (
            <p className="max-w-xl text-2xl leading-snug">{t("noPrice")}</p>
          )}
          <Coefficient key={coefficient} current={coefficient} />
        </div>
        {todo}
      </section>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {rows.length > SHOWN ? (
          <label className="flex items-center gap-3 border-b border-slate-200 px-5">
            <Search className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("search")} placeholder={t("search")} className="w-full py-3.5 text-base outline-none placeholder:text-slate-500" />
          </label>
        ) : null}
        <PriceTable rows={shown} currency={currency} {...act} />
        {needle && !found.length ? <p className="px-5 py-8 text-center text-slate-600">{t("nothing")}</p> : null}
        {!needle && !all && found.length > SHOWN ? <button type="button" onClick={() => setAll(true)} className="w-full border-t border-slate-100 py-3.5 text-base font-medium text-blue-700 hover:bg-slate-50">{t("all", { count: found.length })}</button> : null}
      </div>
      <button
        type="button"
        className="mt-4 inline-flex items-center gap-2 text-base font-medium text-blue-700 hover:underline"
        onClick={() => download(csv(rows.map((r) => [r.sku, r.name, r.cost, r.price, r.price && (r.foreign ?? currency), r.advised]), [t("sku"), t("article"), `${t("cost")} (${currency})`, t("price"), t("currency"), `${t("advised")} (${currency})`], locale), t("file"))}
      >
        <Download className="h-4 w-4" aria-hidden />{t("download")}
      </button>
    </>
  );
}

type Acts = { set: (row: PriceRow, price: string | null) => void; apply: (row: PriceRow) => void; keep: (row: PriceRow) => void };

function PriceTable({ rows, currency, set, apply, keep, alone = false }: Acts & { rows: PriceRow[]; currency: string; alone?: boolean }) {
  const t = useTranslations("overview.prices");
  const locale = useLocale();
  const say = (amount: string | null) => money(amount, currency, locale);
  return (
    <table className="w-full text-base">
      <thead className="hidden border-b border-slate-200 text-sm text-slate-600 sm:table-header-group">
        <tr>
          <th scope="col" className="py-3 pl-5 pr-3 text-left font-medium">{alone ? <span className="sr-only">{t("lastArrival")}</span> : t("article")}</th>
          <th scope="col" className="hidden px-3 py-3 text-right font-medium lg:table-cell">{t("bought")}</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">{t("cost")}</th>
          <th scope="col" className="px-3 py-3 text-right font-medium"><span className="pr-3">{t("price")}</span></th>
          <th scope="col" className="px-3 py-3 text-right font-medium">{t("margin_column")}</th>
          <th scope="col" className="w-52 py-3 pl-3 pr-5 text-right font-medium">{rows.some((r) => r.advised) ? t("advised") : <span className="sr-only">{t("advised")}</span>}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r) => (
          <tr key={r.sku} className="sm:h-14 max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:items-center max-sm:gap-x-4 max-sm:px-5 max-sm:py-4 sm:hover:bg-slate-50">
            <td className="max-sm:col-span-2 sm:pl-5 sm:pr-3">{alone ? <span className="text-slate-600">{t("lastArrival")}</span> : <Link href={skuHref(r.sku)} className="font-medium text-slate-900 hover:text-blue-700 [overflow-wrap:anywhere]">{r.name}</Link>}</td>
            <td className="hidden px-3 text-right tabular-nums text-slate-500 lg:table-cell">{say(r.bought)}</td>
            <td className="text-right tabular-nums max-sm:order-2 max-sm:text-sm max-sm:text-slate-600 sm:px-3">
              <span className="sm:hidden">{t("cost")} </span>
              {r.cost === null ? <span className="text-sm text-slate-600">{t(`waiting.${r.waiting ?? "charges"}`)}</span> : <>{r.estimated ? <span title={t("estimated")}>≈ <span className="sr-only">{t("estimated")}</span></span> : null}{say(r.cost)}</>}
            </td>
            <td className="max-sm:order-1 max-sm:row-span-2 sm:px-3 sm:text-right">
              {r.foreign ? <span className="mr-2 text-sm text-slate-600">{r.foreign}</span> : null}
              <Price key={r.price} row={r} currency={r.foreign ?? currency} onSet={(price) => set(r, price)} />
            </td>
            <td className={`text-right tabular-nums max-sm:order-3 sm:px-3 ${Number(r.margin) < 0 ? "text-red-700" : "text-slate-900"}`}>
              {r.margin === null ? <span className="text-slate-400">—</span> : <><strong className="font-semibold">{say(r.margin)}</strong><span className="ml-2 inline-block w-12 text-sm">{pct(r.pct ?? "0", locale, 0)}</span></>}
            </td>
            <td className={`text-right max-sm:order-4 max-sm:col-span-2 sm:pl-3 sm:pr-5 ${r.advised ? "max-sm:pt-3" : ""}`}>
              {r.advised ? (
                <span className="flex items-center justify-end gap-1 max-sm:flex-row-reverse">
                  <button type="button" onClick={() => keep(r)} title={t("keep", { price: say(r.price) })} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><X className="h-4 w-4" aria-hidden /><span className="sr-only">{t("keepFor", { price: say(r.price), article: r.name })}</span></button>
                  <button type="button" onClick={() => apply(r)} aria-label={t("apply", { price: say(r.advised), article: r.name })} className="rounded-md bg-blue-600 px-4 py-2 font-medium tabular-nums text-white transition-[background-color,transform] hover:bg-blue-700 active:translate-y-px max-sm:flex-1"><span className="sm:hidden">{t("setTo")} </span>{say(r.advised)}</button>
                </span>
              ) : null}
            </td>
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

function Coefficient({ current }: { current: string | null }) {
  const t = useTranslations("overview.prices");
  const locale = useLocale();
  const before = current === null ? "" : decimalDisplay(current.replace(/0+$/, "").replace(/\.$/, ""), locale);
  const [typed, setTyped] = useState(before);
  const [saving, start] = useTransition();
  const commit = () => {
    if (typed.trim() === before) return;
    start(async () => {
      const r = await saveAssumedCoefficient(typed, "/overview");
      if (!r.ok) { setTyped(before); toast.error(r.error); }
    });
  };
  return (
    <label className={`mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-base text-slate-200 transition-opacity ${saving ? "opacity-60" : ""}`}>{t(current === null ? "askCoefficient" : "coefficient")}
      <input value={typed} inputMode="decimal" autoComplete="off" maxLength={6} placeholder={decimalDisplay("1.20", locale)} onChange={(e) => setTyped(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className="w-24 rounded-md bg-white/10 px-3 py-2 text-right text-lg tabular-nums text-white outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-white" />
    </label>
  );
}

/** A figure that moves to its new value instead of jumping: one sees what the click has just done. */
function Figure({ cents: target, currency, locale }: { cents: number; currency: string; locale: string }) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (start === target) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const at = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const part = still ? 1 : Math.min(1, (now - at) / 450);
      from.current = Math.round(start + (target - start) * (1 - (1 - part) ** 3));
      setShown(from.current);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  const words = (n: number) => new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(Math.round(n / 100));
  return <><span aria-hidden>{words(shown)}</span><span className="sr-only">{words(target)}</span></>;
}
