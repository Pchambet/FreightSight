import type { ImportJobResponse, Schemas } from "@/lib/api/client";

type KindInfo = Schemas["ImportKindInfo"];

/** The file's columns that no field reads, in the file's order. */
export function unreadColumns(columns: string[], mapping: Record<string, string>): string[] {
  const read = new Set(Object.values(mapping));
  return columns.filter((c) => !read.has(c));
}

/**
 * What a file of each kind may leave out, and a figure would then be wrong or missing with no word said:
 * while one of these has no column, a column nobody reads may be the one. A costs file is not here, since
 * there any column may be money.
 */
const TELLING: Partial<Record<ImportJobResponse["kind"], string[]>> = {
  PRODUCTS: ["duty_rate", "unit_volume_cbm", "sale_price"],
  PURCHASE_ORDERS: ["sku", "currency", "order_date", "supplier_name"],
  CONTAINERS: ["po_numbers", "ata", "discharged_at"],
};

/**
 * Nothing is left for a person to decide about the columns: every required field has one, every group
 * of which one is needed has one, and no column goes unread that could hold what is still missing. Such
 * a file goes straight to its preview, which names what it did not read — a stock, a remark: every real
 * file has one. Any other stops at the columns, where the question is.
 */
export function readsItself(info: KindInfo, job: Pick<ImportJobResponse, "kind" | "columns" | "mapping">): boolean {
  const mapped = (field: string) => Boolean(job.mapping[field]);
  return (
    info.fields.every((f) => !f.required || mapped(f.field)) &&
    (info.required_one_of ?? []).every((group) => group.some(mapped)) &&
    (unreadColumns(job.columns, job.mapping).length === 0 || (TELLING[job.kind]?.every(mapped) ?? false))
  );
}
