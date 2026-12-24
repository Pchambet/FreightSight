"use client";

import Link from "@/components/ui/AppLink";
import { useMemo, useOptimistic, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
import { saveAssumedCoefficient, savePrice } from "@/features/actions";
import { csv, download } from "@/features/arrival/spreadsheet";
import { skuHref } from "@/features/skus/href";
import { decimalDisplay, money } from "@/lib/format";
import Figure from "./Figure";
import PriceTable from "./PriceTable";
import { cents, repriced, type PriceRow } from "./rows";

const SHOWN = 12;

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
  const save = (row: PriceRow, price: string | null, said: string | null) =>
    start(async () => {
      change({ sku: row.sku, ...(price === row.price ? { advised: null, toRecover: "0" } : repriced(row, price)) });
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
  const set = (row: PriceRow, price: string | null) => save(row, price, price === null ? t("removed", { article: row.name }) : null);
  const apply = (row: PriceRow) => save(row, row.advised, t("applied", { article: row.name, price: say(row.advised) }));
  const keep = (row: PriceRow) => save(row, row.price, t("kept", { article: row.name, price: say(row.price) }));

  return { rows, set, apply, keep };
}

/** One article's price, on its own page. */
export function OnePrice({ row, currency }: { row: PriceRow; currency: string }) {
  const t = useTranslations("overview.prices");
  const { rows, ...act } = usePrices([row], currency);
  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><PriceTable rows={rows} currency={currency} {...act} head={<span className="sr-only">{t("lastArrival")}</span>} name={() => <span className="text-slate-600">{t("lastArrival")}</span>} /></div>;
}

type Props = { rows: PriceRow[]; margin: string | null; coefficient: string | null; currency: string; missing: React.ReactNode; todo: React.ReactNode };

/**
 * What the margins are missing — or, with none to show yet, what they wait for — then the price that
 * gives it back on each article, one click away. The figures are the server's; the screen only shows at
 * once what the click will have changed.
 */
export default function PriceBoard({ rows: saved, margin, coefficient, currency, missing, todo }: Props) {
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
            <p className="max-w-xl text-2xl leading-snug">{missing}</p>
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
        <PriceTable rows={shown} currency={currency} {...act} name={(r) => <Link href={skuHref(r.sku)} className="hover:text-blue-700">{r.name}</Link>} />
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
