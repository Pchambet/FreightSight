import type { Preview } from "./model";

/** A file Excel opens with a double click: semicolons, comma decimals and a byte-order mark in French, where
 * a comma-separated file lands in one column. */
export function csv(rows: (string | null)[][], heading: string[], locale: string): Blob {
  const french = locale === "fr";
  const separator = french ? ";" : ",";
  const cell = (v: string | null) => {
    if (v === null) return "";
    const said = /^-?\d+\.\d+$/.test(v) ? (french ? v.replace(".", ",") : v) : v;
    // A name typed by a person never becomes a formula in the reader's spreadsheet.
    const safe = /^[=+@\t\r-]/.test(said) && !/^-?\d+([.,]\d+)?$/.test(said) ? `'${said}` : said;
    return /["\n]/.test(safe) || safe.includes(separator) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return new Blob(["\ufeff" + [heading, ...rows].map((r) => r.map(cell).join(separator)).join("\r\n")], { type: "text/csv;charset=utf-8" });
}

export const spreadsheet = (result: Preview, locale: string, heading: string[]): Blob =>
  csv(result.goods.map((g) => [g.label, g.quantity.replace(/\.?0+$/, ""), g.unit_price, g.unit_fees, g.unit_landed, g.sale_price, g.unit_margin, g.margin_pct]), heading, locale);

export function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  URL.revokeObjectURL(url);
}
