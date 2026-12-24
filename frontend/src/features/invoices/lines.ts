import { isDuplicateCostNote, splitInvoiceNotes } from "@/features/invoices/lineNotes";
import type { InvoiceLineResponse, InvoiceResponse, Schemas } from "@/lib/api/client";
import type { CostScope, CostType } from "@/lib/domain";

export type Target = { id: string; label: string };
export type Targets = Record<CostScope, Target[]>;
/** What a person said of one line; a field left out stays as it is. */
export type LineDecision = Schemas["InvoiceLineDecision"];
/** The header typed with the charges of a document nobody could read. */
export type TypedHeader = { vendor?: string; invoice_number?: string; invoice_date?: string };
/** A charge typed from the document. */
export type TypedCharge = Schemas["InvoiceLineCreate"];

/** Whether there is anything at all to put a charge on. */
export const hasTargets = (targets: Targets) => Object.values(targets).some((list) => list.length > 0);

/** A cost of this type is already invoiced on the same freight: the API looks each time the page is drawn. */
export const isDuplicate = (line: InvoiceLineResponse) => splitInvoiceNotes(line.notes).some(isDuplicateCostNote);

/**
 * The lines that become costs. A line kept before it was billed elsewhere is left out again. Until someone has decided, the whole invoice but what is already billed;
 * after that, what they kept, be it nothing: a decision is always saved for every line at once.
 * `decided` is the API's: no line accepted says nothing by itself. A choice on its way there shows in
 * the lines first.
 */
export function keptLines(lines: InvoiceLineResponse[], decided: boolean): Set<string> {
  const said = decided || lines.some((l) => l.accepted);
  return new Set(lines.filter((l) => (said ? l.accepted && !l.billed_since : !isDuplicate(l))).map((l) => l.id));
}

/** Whose invoice it is: what the « already recorded » check compares, and what a person's answer to it is about. */
export const headerOf = (invoice: Pick<InvoiceResponse, "vendor" | "invoice_number" | "invoice_date">) => JSON.stringify([invoice.vendor, invoice.invoice_number, invoice.invoice_date]);

/**
 * The type the screen shows, which is the one « Valider » writes: « Autre » when the wording says
 * nothing. A refund has none to propose: it can only reduce a charge of its own type.
 */
export const shownType = (line: InvoiceLineResponse): CostType | null => line.cost_type ?? (line.refund ? null : "OTHER");

/**
 * A refund line — any line of a credit note, or a negative line with no charge of its type beside it
 * — reduces an invoiced cost instead of creating one. The cost it reduces, as the API will read it at
 * confirmation: the one named on the line; else the one named on another refund line of the same
 * type, target and currency; else the only invoiced cost of that type on that target in that currency.
 */
export function refundCosts(lines: InvoiceLineResponse[]): Map<string, string | null> {
  const key = (l: InvoiceLineResponse) => [l.scope, l.target_id, l.cost_type, l.currency].join("|");
  const named = new Map<string, Set<string>>();
  for (const l of lines) if (l.refund && l.credit_cost_id) named.set(key(l), (named.get(key(l)) ?? new Set()).add(l.credit_cost_id));
  const out = new Map<string, string | null>();
  for (const l of lines) {
    if (!l.refund) continue;
    const siblings = [...(named.get(key(l)) ?? [])];
    const same = (l.credit_candidates ?? []).filter((c) => c.currency === l.currency);
    out.set(l.id, l.credit_cost_id ?? (siblings.length === 1 ? siblings[0] : same.length === 1 ? same[0].id : null));
  }
  return out;
}

/** What still stands between a line and a cost, « Autre » being an answer. */
export const isIncomplete = (line: InvoiceLineResponse, refundTo: string | null | undefined) => !line.target_id || !shownType(line) || (!!line.refund && !refundTo);
