import type { useTranslations } from "next-intl";
import type { ImportJobResponse } from "@/lib/api/client";
import { money } from "@/lib/format";

type Translate = ReturnType<typeof useTranslations<"imports">>;

/** What an import did, in one line: only what it brought or changed, never a list of zeros. */
export function importResultLine(job: ImportJobResponse, t: Translate, baseCurrency: string, locale: string): string {
  const r = job.report;
  if (job.kind === "COSTS") {
    // The total leaves out the import VAT the file brought: tracked, never a landed cost.
    return t("result.costs", { count: r.costs_created ?? 0, amount: money(r.money?.total_base ?? "0", baseCurrency, locale), vat: r.money?.by_type?.some((x) => x.cost_type === "IMPORT_VAT") ? "yes" : "no" });
  }
  const said: [Parameters<Translate>[0], number | null | undefined][] =
    job.kind === "PRODUCTS"
      ? [["result.products", r.products_created], ["result.productsUpdated", r.products_updated]]
      : job.kind === "CONTAINERS"
        ? [["result.containers", r.containers_created], ["result.containersUpdated", r.containers_updated], ["result.dated", r.containers_dated], ["result.loads", r.loads_created]]
        : [["result.orders", r.purchase_orders_created], ["result.lines", r.lines_created], ["result.linesUpdated", r.lines_updated], ["result.containers", r.containers_created], ["result.loads", r.loads_created]];
  const parts = said.filter(([, count]) => count).map(([key, count]) => t(key, { count: count ?? 0 }));
  return parts.length ? parts.join(", ") : t("result.nothing");
}

/** The rows of the file that did not go in: the report's own count, not the rows that carry an error —
 * a box or a bill refused whole drops rows with no error of their own. */
export function rowsLeftOut(report: Pick<ImportJobResponse["report"], "row_count" | "valid_rows">): number {
  return Math.max(report.row_count - report.valid_rows, 0);
}
