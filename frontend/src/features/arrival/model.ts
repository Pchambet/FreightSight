import type { Schemas } from "@/lib/api/client";
import type { CostType } from "@/lib/domain";

export type Reading = Schemas["ArrivalReading"];
export type Preview = Schemas["ArrivalPreview"];
export type PreviewRequest = Schemas["ArrivalPreviewRequest"];
export type TradeCurrency = NonNullable<PreviewRequest["currency"]>;
export const CURRENCIES: TradeCurrency[] = ["EUR", "USD", "CNY", "GBP", "CHF"];

/** Every figure stays as it was typed until it is sent: the calculation is the server's. */
export type Charge = { key: string; description: string; amount: string; currency: TradeCurrency; cost_type: CostType };
export type Invoice = {
  key: string;
  /** Null for charges typed by hand. */
  reading: Reading | null;
  file: File | null;
  /** The invoice's own date, as YYYY-MM-DD: it sets the exchange rate and the month. Empty means today. */
  date: string;
  charges: Charge[];
  /** What the charges have to reach, in cents; null when the invoice prints no total we could read. */
  expected: number | null;
};
export type Good = { key: string; label: string; quantity: string; unit_price: string; sale_price: string; volume_m3: string };
export type Draft = { invoices: Invoice[]; goods: Good[]; currency: TradeCurrency; coefficient: string };

export const GOOD_COLUMNS = ["label", "quantity", "unit_price", "sale_price", "volume_m3"] as const;
export type GoodColumn = (typeof GOOD_COLUMNS)[number];

// Unique across visits too: a kept draft comes back among rows made since.
const key = () => crypto.randomUUID();
export const blankGood = (from: Partial<Omit<Good, "key">> = {}): Good => ({ label: "", quantity: "", unit_price: "", sale_price: "", volume_m3: "", ...from, key: key() });
export const blankCharge = (from: Partial<Omit<Charge, "key">> = {}): Charge => ({ description: "", amount: "", currency: "EUR", cost_type: "OTHER", ...from, key: key() });
export const emptyDraft = (coefficient = ""): Draft => ({ invoices: [], goods: [blankGood()], currency: "EUR", coefficient });

const bare = (typed: string) => typed.replace(/[\s\u00a0\u202f€$£]/g, "").replace(/^\u2212/, "-");
/** "1,200" or "1.200": twelve hundred to some, one and a fifth to others. "0,125" leaves no doubt. */
const LONE_GROUP = /^[1-9]\d{0,2}[.,]\d{3}$/;
const GROUPS = /^[1-9]\d{0,2}([.,])\d{3}(\1\d{3})+$/;

/**
 * "1 234,56", "1.234,56", "1,234.56", "21" → "1234.56"… Null for what is not a number. `thousands` is for
 * a count of pieces or an amount in cents, where "1.200" and "1,200" can only be twelve hundred.
 */
export function toDecimal(typed: string, { thousands = false, signed = false } = {}): string | null {
  let n = bare(typed);
  const sign = signed && n.startsWith("-") ? "-" : "";
  if (sign) n = n.slice(1);
  if (GROUPS.test(n) || (thousands && LONE_GROUP.test(n))) n = n.replace(/[.,]/g, "");
  if (n.includes(",") && n.includes(".")) n = n.lastIndexOf(",") > n.lastIndexOf(".") ? n.replace(/\./g, "").replace(",", ".") : n.replace(/,/g, "");
  else n = n.replace(",", ".");
  // « 21, » is « 21,5 » being typed: the answer on screen must not blink off between the two keys.
  n = n.replace(/\.$/, "");
  return /^\d{1,10}(\.\d{1,4})?$/.test(n) ? sign + n : null;
}

/** A charge: in cents, and below zero for a refund. */
export const toAmount = (typed: string) => toDecimal(typed, { signed: true, thousands: true });
export const cents = (amount: string): number => Math.round(Number(toAmount(amount) ?? 0) * 100);
/** A price that reads two ways a thousand times apart is asked again, never guessed. */
export const isAmbiguous = (price: string) => LONE_GROUP.test(bare(price));
/** The charges of one invoice, in cents; null when they are not all in one currency, and so have no sum. */
export const sumOf = (charges: Charge[]): number | null => (new Set(charges.map((c) => c.currency)).size > 1 ? null : charges.reduce((sum, c) => sum + cents(c.amount), 0));

const known = (currency: string): TradeCurrency => CURRENCIES.find((c) => c === currency) ?? "EUR";

export function fromReading(reading: Reading, file: File | null): Invoice {
  const charges = reading.charges.map((c) => blankCharge({ description: c.description ?? "", amount: c.amount, currency: known(c.currency ?? "EUR"), cost_type: c.cost_type }));
  const sum = sumOf(charges);
  const expected = sum === null || (!reading.checked && reading.difference === null) ? null : sum - Math.round(Number(reading.difference ?? 0) * 100);
  return { key: key(), reading, file, date: reading.invoice_date ?? "", charges, expected };
}

/** The four charges people know by heart when the PDF is not at hand, or is a scan. */
export const byHand = (file: File | null = null): Invoice => ({
  key: key(),
  reading: null,
  file,
  date: "",
  expected: null,
  charges: (["OCEAN_FREIGHT", "CUSTOMS_DUTY", "CUSTOMS_BROKERAGE", "DRAYAGE"] as const).map((cost_type) => blankCharge({ cost_type })),
});

const isTyped = (charge: Charge) => charge.amount.trim() !== "";
/** A document on screen whose charges are in no figure yet: a scan nobody has typed. */
export const isUncounted = (invoice: Invoice) => invoice.file !== null && !invoice.charges.some(isTyped);

/** The same invoice dropped twice would be paid for twice. */
export function isAmong(invoices: Invoice[], next: Invoice): boolean {
  return invoices.some((i) => {
    if (!i.reading || !next.reading) return !i.reading && !next.reading && i.file !== null && i.file.name === next.file?.name && i.file.size === next.file.size;
    if (!next.reading.invoice_number) return JSON.stringify(i.reading) === JSON.stringify(next.reading);
    return i.reading.invoice_number === next.reading.invoice_number && i.reading.vendor === next.reading.vendor;
  });
}

export const isStarted = (good: Good) => GOOD_COLUMNS.some((c) => good[c].trim() !== "");
export const containersOf = (draft: Draft) => [...new Set(draft.invoices.flatMap((i) => i.reading?.container_numbers ?? []))];

/** Which cells hold something that is not a usable figure. An empty price of sale or volume is fine. */
export function badCells(good: Good): GoodColumn[] {
  if (!isStarted(good)) return [];
  const bad: GoodColumn[] = [];
  if (!(Number(toDecimal(good.quantity, { thousands: true })) > 0)) bad.push("quantity");
  if (toDecimal(good.unit_price) === null || isAmbiguous(good.unit_price)) bad.push("unit_price");
  for (const c of ["sale_price", "volume_m3"] as const) if (good[c].trim() && (!(Number(toDecimal(good[c])) > 0) || (c === "sale_price" && isAmbiguous(good[c])))) bad.push(c);
  return bad;
}

/** What to send for a calculation, or null while something is missing. Articles without a name get one. */
export function request(draft: Draft, unnamed: (n: number) => string): PreviewRequest | null {
  const goods = draft.goods.filter(isStarted);
  const invoices = draft.invoices.map((i) => ({ ...i, charges: i.charges.filter(isTyped) })).filter((i) => i.charges.length > 0);
  if (!goods.length || !invoices.length) return null;
  if (goods.some((g) => badCells(g).length) || invoices.some((i) => i.charges.some((c) => toAmount(c.amount) === null))) return null;
  const coefficient = toDecimal(draft.coefficient);
  return {
    currency: draft.currency,
    assumed_coefficient: coefficient !== null && Number(coefficient) >= 1 && Number(coefficient) <= 10 ? coefficient : null,
    goods: goods.map((g, i) => ({
      label: g.label.trim() || unnamed(i + 1),
      quantity: toDecimal(g.quantity, { thousands: true })!,
      unit_price: toDecimal(g.unit_price)!,
      sale_price: g.sale_price.trim() ? toDecimal(g.sale_price) : null,
      volume_m3: g.volume_m3.trim() ? toDecimal(g.volume_m3) : null,
    })),
    invoices: invoices.map((i) => ({
      // A year being typed goes through 0002 and 0020 first.
      invoice_date: i.date >= "2000" ? i.date : null,
      charges: i.charges.map((c) => ({ description: c.description, amount: (cents(c.amount) / 100).toFixed(2), currency: c.currency, cost_type: c.cost_type })),
    })),
  };
}

/** A block copied from a spreadsheet, laid from one cell to the right and downwards. A first line that
 * holds words where a quantity belongs is the table's heading, and is left out. */
export function paste(goods: Good[], row: number, column: GoodColumn, text: string): Good[] {
  const from = GOOD_COLUMNS.indexOf(column);
  const block = text.replace(/\r/g, "").split("\n").filter((line) => line.trim()).map((line) => line.split("\t").map((cell) => cell.trim()));
  const quantity = GOOD_COLUMNS.indexOf("quantity") - from;
  if (block.length > 1 && quantity >= 0 && block[0][quantity] && toDecimal(block[0][quantity], { thousands: true }) === null) block.shift();
  const next = goods.map((g) => ({ ...g }));
  block.forEach((cells, dr) => {
    while (next.length <= row + dr) next.push(blankGood());
    cells.forEach((value, dc) => {
      const target = GOOD_COLUMNS[from + dc];
      if (target) next[row + dr][target] = value;
    });
  });
  return next;
}
