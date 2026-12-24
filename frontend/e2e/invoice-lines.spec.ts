import { expect, test } from "@playwright/test";
import { headerOf, keptLines } from "../src/features/invoices/lines";
import type { InvoiceLineResponse } from "../src/lib/api/client";

const line = (id: string, more: Partial<InvoiceLineResponse> = {}): InvoiceLineResponse => ({ id, line_no: 1, description: id, amount: "10.00", currency: "EUR", cost_type: "THC", scope: "CONTAINER", target_id: "box", confidence: "0.60", accepted: false, billed_since: false, notes: null, cost_id: null, refund: false, ...more });
const BILLED = "@single_container|MSCU4821990; @duplicate_cost|THC|Transit; Fils|FA-1|264.00|EUR|CONTAINER";
const kept = (lines: InvoiceLineResponse[], decided: boolean) => [...keptLines(lines, decided)];

test("until someone has decided, an invoice is kept whole, but for what is already billed", () => {
  expect(kept([line("a"), line("b", { notes: BILLED })], false)).toEqual(["a"]);
});

test("a line left out does not come back when the last one kept is taken out", () => {
  // B was left out by hand; A, kept, was then refused as already billed. Nothing is accepted any more.
  const lines = [line("a", { notes: BILLED }), line("b")];
  expect(kept(lines, true)).toEqual([]);
  // The same lines, before anyone looked: only the decision tells the two apart.
  expect(kept(lines, false)).toEqual(["b"]);
});

test("a line billed twice counts once a person has said so", () => {
  expect(kept([line("a", { notes: BILLED, accepted: true }), line("b")], true)).toEqual(["a"]);
});

test("a line kept before it was billed elsewhere is left out again", () => {
  expect(kept([line("a", { notes: BILLED, accepted: true, billed_since: true }), line("b", { accepted: true })], true)).toEqual(["b"]);
});

test("an answer about one header does not hold for another", () => {
  const header = { vendor: "Transit", invoice_number: "FA-1", invoice_date: "2026-12-01" };
  expect(headerOf(header)).toBe(headerOf({ ...header }));
  expect(headerOf({ ...header, invoice_number: "FA-2" })).not.toBe(headerOf(header));
});
