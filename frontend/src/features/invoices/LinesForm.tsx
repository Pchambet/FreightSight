"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { btnPrimary, btnSecondary, input } from "@/components/layout/AppShell";
import { AmountInput, amountOf, TargetSelect, TypeSelect, type TargetValue } from "@/features/invoices/fields";
import { shownType, type LineDecision, type Targets, type TypedCharge } from "@/features/invoices/lines";
import type { InvoiceLineResponse } from "@/lib/api/client";
import type { CostType } from "@/lib/domain";
import { decimalDisplay } from "@/lib/format";

/** A line as it is being corrected; `line` is null for one typed here, which the reading missed. */
type Row = { key: string; line: InvoiceLineResponse | null; description: string; amount: string; currency: string; type: CostType | ""; target: TargetValue | null; kept: boolean };

const same = (a: TargetValue | null, b: TargetValue | null) => a?.target_id === b?.target_id && a?.scope === b?.scope;
const isBlank = (r: Row) => !r.line && !r.amount.trim() && !r.description.trim();
const isWrong = (r: Row) => !isBlank(r) && amountOf(r.amount) === null;

/**
 * Every field of every line, for what the reading got wrong. Nothing is written before « Enregistrer »,
 * and then all of it at once: the reading comes back corrected, and is what the person confirms.
 */
export default function LinesForm({ lines, kept, targets, currency, busy, onSave, onCancel, onRetry }: { lines: InvoiceLineResponse[]; kept: Set<string>; targets: Targets; currency: string; busy: boolean; onSave: (decisions: LineDecision[], added: TypedCharge[]) => void; onCancel: () => void; onRetry: () => void }) {
  const t = useTranslations("invoices.detail");
  const tl = useTranslations("invoices.line");
  const locale = useLocale();
  const form = useRef<HTMLFormElement>(null);
  const [rows, setRows] = useState<Row[]>(() =>
    lines.map((l) => ({ key: l.id, line: l, description: l.description, amount: decimalDisplay(l.amount, locale), currency: l.currency, type: shownType(l) ?? "", target: l.scope && l.target_id ? { scope: l.scope, target_id: l.target_id } : null, kept: kept.has(l.id) })));
  const first = rows[0]?.target ?? null;
  // One target for the whole invoice, which is nearly every invoice, until its lines have their own —
  // or several have none: the list above would stand on « one per line » with no list per line below.
  const [perLine, setPerLine] = useState(() => !rows.every((r) => same(r.target, first)) || (!first && rows.length > 1));
  const change = (key: string, to: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...to } : r)));

  const submit = () => {
    const wrong = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (wrong) return wrong.focus();
    onSave(
      rows.flatMap(({ line: l, ...r }) => (l ? [{
        id: l.id,
        accepted: r.kept,
        ...(Number(amountOf(r.amount)) !== Number(l.amount) ? { amount: amountOf(r.amount) } : {}),
        ...(r.currency !== l.currency ? { currency: r.currency } : {}),
        ...(r.type && r.type !== l.cost_type ? { cost_type: r.type } : {}),
        ...(r.target && r.target.target_id !== l.target_id ? r.target : {}),
      }] : [])),
      rows.filter((r) => !r.line && !isBlank(r)).map((r) => ({ description: r.description.trim(), amount: amountOf(r.amount)!, currency: r.currency, cost_type: r.type || null, ...r.target, accepted: r.kept })),
    );
  };

  return (
    <form ref={form} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="px-5 pt-5">
        <TargetSelect
          targets={targets}
          value={perLine ? null : first}
          empty={rows.length > 1 ? tl("perLine") : undefined}
          disabled={busy}
          onChange={(target) => { setPerLine(target === null); if (target) setRows((all) => all.map((r) => ({ ...r, target }))); }}
          className="!w-auto max-w-full"
        />
      </div>
      <ul className="px-5 py-2">
        {rows.map((r) => (
          <li key={r.key} className="flex gap-3 py-3">
            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={r.kept} disabled={busy} aria-label={tl("accepted", { line: r.description || tl("description") })} onChange={(e) => change(r.key, { kept: e.target.checked })} />
            <div className={`min-w-0 flex-1 ${r.kept ? "" : "opacity-60"}`}>
              {r.line ? <p className="truncate text-sm text-slate-600" title={r.description}>{r.description}</p> : <input aria-label={tl("description")} placeholder={tl("description")} autoFocus value={r.description} disabled={busy} maxLength={500} onChange={(e) => change(r.key, { description: e.target.value })} className={`${input} !px-2`} />}
              <div className="mt-1 grid grid-cols-[minmax(0,1fr)_4rem] gap-2 sm:grid-cols-[minmax(0,1fr)_6.5rem_3.75rem]">
                <TypeSelect value={r.type} disabled={busy} onChange={(type) => change(r.key, { type })} className="max-sm:col-span-2" />
                <AmountInput value={r.amount} disabled={busy} missing={isWrong(r)} onChange={(amount) => change(r.key, { amount })} />
                <input aria-label={tl("currency")} aria-invalid={!/^[A-Z]{3}$/.test(r.currency) || undefined} value={r.currency} maxLength={3} disabled={busy} onChange={(e) => change(r.key, { currency: e.target.value.toUpperCase() })} className={`${input} !px-2`} />
                {perLine ? <TargetSelect targets={targets} value={r.target} disabled={busy} onChange={(target) => change(r.key, { target })} className="col-span-full" /> : null}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" disabled={busy} onClick={() => { if (!first) setPerLine(true); setRows((all) => [...all, { key: crypto.randomUUID(), line: null, description: "", amount: "", currency: currency, type: "", target: perLine ? null : first, kept: true }]); }} className="mx-5 mb-4 text-base text-blue-700 underline underline-offset-2 hover:no-underline">{t("addLine")}</button>
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 px-5 py-4">
        <button type="submit" disabled={busy} className={`${btnPrimary} !px-6 !py-3`}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}{tl("save")}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={btnSecondary}>{t("cancel")}</button>
        <button type="button" disabled={busy} onClick={onRetry} className="ml-auto text-base text-slate-600 hover:text-slate-900">{t("retry")}</button>
      </div>
    </form>
  );
}
