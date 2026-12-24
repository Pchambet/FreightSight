import type { Schemas } from "@/lib/api/client";

type Sku = Schemas["SkuSummary"];

export const cents = (amount: string | null) => Math.round(Number(amount ?? 0) * 100);

/** One article on the home screen: what it costs, what it is sold for, and what it should be. */
export type PriceRow = {
  sku: string;
  name: string;
  /** Null while no arrival has a real cost; `waiting` says for what. */
  cost: string | null;
  waiting: "charges" | "rate" | "held" | null;
  bought: string | null;
  estimated: boolean;
  price: string | null;
  /** The price's currency when it is not the company's: shown, and compared with nothing. */
  foreign: string | null;
  margin: string | null;
  pct: string | null;
  advised: string | null;
  advisedMargin: string | null;
  advisedPct: string | null;
  toRecover: string;
  /** What the margin meant is read from, as stored: sent back to undo a decision. */
  meant: { price?: string | null; cost?: string | null };
};

/** What a click brings back first, then the thinnest margins, then the articles still without a price. */
export function priceRows(skus: Sku[], currency: string): PriceRow[] {
  return skus
    .map((s): PriceRow => ({
      sku: s.sku,
      name: s.description || s.sku,
      cost: s.pricing?.cost ?? null,
      waiting: s.pricing ? null : s.fob_missing ? "rate" : s.containers_held ? "held" : "charges",
      bought: s.pricing?.bought ?? s.unit_fob,
      estimated: s.pricing?.estimated ?? false,
      price: s.sale_price && Number(s.sale_price) > 0 ? s.sale_price : null,
      foreign: s.sale_price && s.sale_currency && s.sale_currency !== currency ? s.sale_currency : null,
      margin: s.pricing?.margin_unit ?? null,
      pct: s.pricing?.margin_pct ?? null,
      advised: s.pricing?.advised_price ?? null,
      advisedMargin: s.pricing?.advised_margin_unit ?? null,
      advisedPct: s.pricing?.advised_margin_pct ?? null,
      toRecover: s.pricing?.to_recover ?? "0",
      meant: s.pricing?.meant ?? { price: null, cost: null },
    }))
    .sort((a, b) => Number(b.toRecover) - Number(a.toRecover) || rank(a.pct) - rank(b.pct) || a.name.localeCompare(b.name));
}

const rank = (pct: string | null) => (pct === null ? Infinity : Number(pct));

/** What a row becomes at once when its price is changed (`null`: taken away): decided, nothing is advised any more. */
export function repriced(row: PriceRow, price: string | null): Partial<PriceRow> {
  const settled = { price, advised: null, toRecover: "0" };
  if (price === null) return { ...settled, foreign: null, margin: null, pct: null };
  if (price === row.advised) return { ...settled, margin: row.advisedMargin, pct: row.advisedPct };
  if (row.foreign || row.cost === null) return settled;
  const left = cents(price) - cents(row.cost);
  return { ...settled, margin: (left / 100).toFixed(2), pct: ((left / cents(price)) * 100).toFixed(1) };
}
