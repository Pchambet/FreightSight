"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { input } from "@/components/layout/AppShell";
import { ASKS, TargetSelect, TypeSelect } from "@/features/invoices/fields";
import { formatInvoiceNote, isDuplicateCostNote, isInformativeNote, splitInvoiceNotes } from "@/features/invoices/lineNotes";
import { hasTargets, keptLines, refundCosts, shownType, type LineDecision, type Targets } from "@/features/invoices/lines";
import type { InvoiceLineResponse, InvoiceResponse } from "@/lib/api/client";
import type { CostType } from "@/lib/domain";
import { dateShort, money } from "@/lib/format";

/** Saves what is said of the lines; absent once the invoice is decided, and nothing asks any more. */
type Save = (decisions: LineDecision[]) => void;

const targetOf = (l: InvoiceLineResponse) => (l.scope && l.target_id ? { scope: l.scope, target_id: l.target_id } : null);

type RowProps = {
  line: InvoiceLineResponse;
  /** Null when the container is asked for once, above the lines. */
  targets: Targets | null;
  /** Its type comes up more than once on the invoice. */
  repeated: boolean;
  box: string | null;
  kept: boolean;
  refundTo: string | null;
  busy: boolean;
  onSave?: Save;
  onCount: () => void;
};

function Row({ line, targets, repeated, box, kept, refundTo, busy, onSave, onCount }: RowProps) {
  const t = useTranslations("invoices.line");
  const noteT = useTranslations("invoices.lineNotes");
  const types = useTranslations("domain.costType");
  const locale = useLocale();
  // A question stays where it was asked once it is answered, so that a wrong choice can be taken back.
  const [asksType] = useState(line.cost_type === null);
  const [asksTarget] = useState(line.target_id === null);
  const type = shownType(line);
  const candidates = line.credit_candidates ?? [];
  const asksRefund = !!line.refund && !!line.target_id && !!line.cost_type && (candidates.length > 1 || !refundTo);
  const billed = splitInvoiceNotes(line.notes).find(isDuplicateCostNote);
  const amount = money(line.amount, line.currency, locale);
  const label = line.cost_type ? types(line.cost_type) : line.description;
  // The invoice's own wording, where the type alone does not say which line of the paper this is.
  const wording = line.cost_type && (repeated || billed) && line.description.toLowerCase() !== label.toLowerCase() ? line.description : null;
  return (
    <li className={`py-1.5 text-lg ${kept ? "" : "text-slate-600"}`}>
      <div className="flex items-baseline justify-between gap-6">
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1 sm:flex-nowrap">
          {onSave && asksType ? (
            <>
              <span className="min-w-0 max-w-full truncate" title={line.description}>{line.description}</span>
              <TypeSelect value={type ?? ""} missing={kept && !type} disabled={busy} onChange={(cost_type) => onSave([{ id: line.id, cost_type }])} className="!w-auto max-w-full shrink-0 field-sizing-content !py-1" />
            </>
          ) : (
            <>
              {line.cost_type ? <span className="min-w-0 sm:shrink-0">{label}</span> : <span className="min-w-0 max-w-full truncate" title={label}>{label}</span>}
              {wording ? <span className="min-w-0 max-w-full truncate text-sm text-slate-600" title={wording}>{wording}</span> : null}
            </>
          )}
          {line.refund ? <span className="shrink-0 text-sm text-emerald-800">{t("refund")}</span> : null}
        </span>
        {kept ? <span className="shrink-0 tabular-nums">{amount}</span> : <s className="shrink-0 tabular-nums">{amount}</s>}
      </div>
      {box && !(onSave && asksTarget) ? <p className="text-sm text-slate-600">{box}</p> : null}
      {onSave && asksTarget && targets ? <TargetSelect targets={targets} value={targetOf(line)} missing={kept && !line.target_id} disabled={busy} onChange={(target) => target && onSave([{ id: line.id, ...target }])} className="mt-1 !w-auto max-w-full field-sizing-content !py-1" /> : null}
      {onSave && kept && asksRefund ? (
        candidates.length ? (
          <select aria-label={t("refundTo")} data-missing={refundTo ? undefined : "true"} value={refundTo ?? ""} disabled={busy} onChange={(e) => onSave([{ id: line.id, credit_cost_id: e.target.value }])} className={`${input} mt-1 !px-2 !py-1 ${refundTo ? "" : ASKS}`}>
            {refundTo ? null : <option value="">{t("refundChoose")}</option>}
            {candidates.map((c) => <option key={c.id} value={c.id}>{t("refundOption", { date: dateShort(c.cost_date, locale), invoice: [c.vendor, c.invoice_number].filter(Boolean).join(" · ") || "—", amount: money(c.amount, c.currency, locale) })}</option>)}
          </select>
        ) : <p className="text-sm text-amber-800">{t("refundNone")}</p>
      ) : null}
      {billed && (onSave || !kept) ? (
        <p className="flex flex-wrap items-baseline gap-x-3 text-sm text-amber-800">
          {formatInvoiceNote(billed, noteT, (k) => types(k as CostType), locale, line.currency)}
          {onSave ? <button type="button" disabled={busy} onClick={onCount} className="text-blue-700 underline underline-offset-2 hover:no-underline">{t(kept ? "leaveOut" : "countAnyway")}</button> : null}
        </p>
      ) : null}
    </li>
  );
}

/**
 * The lines as the invoice says them, to be read: the type, the amount, and the box they are for once.
 * Only what is missing asks for something, in its own place, and a line already billed is left out.
 */
export default function ReadLines({ invoice, lines, targets, busy = false, onSave }: { invoice: InvoiceResponse; lines: InvoiceLineResponse[]; targets: Targets; busy?: boolean; onSave?: Save }) {
  const t = useTranslations("invoices.detail");
  const noteT = useTranslations("invoices.lineNotes");
  const types = useTranslations("domain.costType");
  const locale = useLocale();
  const [asksBox] = useState(lines.every((l) => !l.target_id));
  const kept = keptLines(lines, invoice.decided);
  const refunds = refundCosts(lines);
  const label = (l: InvoiceLineResponse) => (l.scope && l.target_id ? targets[l.scope].find((o) => o.id === l.target_id)?.label ?? null : null);
  const boxes = [...new Set(lines.map(label))];
  const one = boxes.length === 1 ? boxes[0] : null;
  const times = new Map<CostType | null, number>();
  for (const l of lines) times.set(l.cost_type, (times.get(l.cost_type) ?? 0) + 1);
  // What holds for several lines (a rate that is missing, a container that is not on file) is said once,
  // and no longer once the line has been given a container.
  const said = new Set(onSave ? lines.flatMap((l) => splitInvoiceNotes(l.notes).filter((n) => !isInformativeNote(n) && !isDuplicateCostNote(n) && !(l.target_id && n.startsWith("@unknown_container|"))).map((n) => formatInvoiceNote(n, noteT, (k) => types(k as CostType), locale, l.currency))) : []);
  const currencies = new Set(lines.map((l) => l.currency));
  const sum = (of: InvoiceLineResponse[]) => money(of.reduce((cents, l) => cents + Math.round(Number(l.amount) * 100), 0) / 100, lines[0].currency, locale);
  const counted = lines.filter((l) => kept.has(l.id));
  const whole = counted.length === lines.length;
  // The document prints another total before tax: what the lines add up to is not called by its name.
  const contradicted = !invoice.adds_up && (invoice.subtotal_amount !== null || (invoice.total_amount !== null && invoice.vat_amount !== null));

  const row = (l: InvoiceLineResponse) => (
    <Row
      key={l.id}
      line={l}
      targets={asksBox ? null : targets}
      repeated={l.cost_type !== null && times.get(l.cost_type)! > 1}
      box={one ? null : label(l)}
      kept={kept.has(l.id)}
      refundTo={refunds.get(l.id) ?? null}
      busy={busy}
      onSave={onSave}
      onCount={() => onSave?.(lines.map((x) => ({ id: x.id, accepted: kept.has(x.id) !== (x.id === l.id) })))}
    />
  );
  // Once confirmed, a line left out is no cost: it is read apart from those that are.
  const apart = invoice.status === "CONFIRMED" && !whole;
  return (
    <div className="p-5">
      {said.size ? <ul className="mb-3 space-y-1 text-base text-amber-800">{[...said].map((s) => <li key={s}>{s}</li>)}</ul> : null}
      {onSave && asksBox && hasTargets(targets) ? (
        <TargetSelect targets={targets} value={targetOf(lines[0])} disabled={busy} onChange={(target) => target && onSave(lines.map((l) => ({ id: l.id, ...target })))} className="mb-2 !w-auto max-w-full field-sizing-content !text-lg" />
      ) : one ? <h2 className="mb-2 text-lg font-medium">{one}</h2> : null}
      <ul>{(apart ? counted : lines).map(row)}</ul>
      {currencies.size === 1 && counted.length ? <p className="mt-2 flex justify-between gap-6 text-lg font-semibold"><span>{t(whole && !contradicted ? "sum" : "kept")}</span><span className="tabular-nums">{sum(counted)}</span></p> : null}
      {invoice.adds_up ? <p className="mt-3 flex items-center gap-2 text-base text-emerald-800"><Check className="h-5 w-5 shrink-0" aria-hidden />{whole ? t("wholeFound") : t("wholeFoundOf", { amount: sum(lines) })}</p> : null}
      {apart ? (
        <>
          <h3 className="mt-6 text-base text-slate-600">{t("leftOut")}</h3>
          <ul>{lines.filter((l) => !kept.has(l.id)).map(row)}</ul>
        </>
      ) : null}
    </div>
  );
}
