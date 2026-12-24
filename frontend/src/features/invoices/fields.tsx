"use client";

import { useLocale, useTranslations } from "next-intl";
import { input } from "@/components/layout/AppShell";
import { cents, toAmount } from "@/features/arrival/model";
import type { Targets } from "@/features/invoices/lines";
import { COST_SCOPES, COST_TYPES, type CostScope, type CostType } from "@/lib/domain";
import { amountPlaceholder } from "@/lib/format";

/** Amber until it is answered: the only fields of the page that ask for something. */
export const ASKS = "!border-amber-500 !bg-amber-50";
/** `missing` is where « Valider » puts the cursor; `quiet` says it without the colour, on a form nobody has tried to send. */
type Field = { disabled?: boolean; className?: string; missing?: boolean; quiet?: boolean };

/** An amount as the API takes it, or null for what is not one: a line is never worth zero. */
export const amountOf = (typed: string): string | null => (toAmount(typed) !== null && cents(typed) !== 0 ? (cents(typed) / 100).toFixed(2) : null);

export function TypeSelect({ value, onChange, className = "", missing = !value, quiet = false, ...rest }: Field & { value: CostType | ""; onChange: (type: CostType) => void; autoFocus?: boolean }) {
  const t = useTranslations("invoices.line");
  const types = useTranslations("domain.costType");
  return (
    <select {...rest} aria-label={t("costType")} data-missing={missing || undefined} value={value} onChange={(e) => onChange(e.target.value as CostType)} className={`${input} !px-2 ${missing && !quiet ? ASKS : ""} ${className}`}>
      {value ? null : <option value="">{t("chooseType")}</option>}
      {COST_TYPES.map((c) => <option key={c} value={c}>{types(c)}</option>)}
    </select>
  );
}

export type TargetValue = { scope: CostScope; target_id: string };

/** What a line is for, in one list: the containers first, then the shipments and the orders. */
export function TargetSelect({ targets, value, onChange, empty, className = "", missing = !value && !empty, quiet = false, ...rest }: Field & { targets: Targets; value: TargetValue | null; onChange: (target: TargetValue | null) => void; empty?: string }) {
  const t = useTranslations("invoices.line");
  const scopes = useTranslations("domain.costScope");
  const groups = (["CONTAINER", ...COST_SCOPES.filter((s) => s !== "CONTAINER")] as const).filter((s) => targets[s].length);
  // A target the lists no longer hold (an archived container) is still what the line says.
  const unlisted = value && !targets[value.scope].some((o) => o.id === value.target_id);
  const options = (scope: CostScope) => targets[scope].map((o) => <option key={o.id} value={`${scope}:${o.id}`}>{o.label}</option>);
  return (
    <select
      {...rest}
      aria-label={t("target")}
      data-missing={missing || undefined}
      value={value ? `${value.scope}:${value.target_id}` : ""}
      onChange={(e) => { const [scope, target_id] = e.target.value.split(":"); onChange(target_id ? { scope: scope as CostScope, target_id } : null); }}
      className={`${input} !px-2 ${missing && !quiet ? ASKS : ""} ${className}`}
    >
      {value && !empty ? null : <option value="">{empty ?? t("chooseTarget")}</option>}
      {unlisted ? <option value={`${value.scope}:${value.target_id}`}>{scopes(value.scope)}</option> : null}
      {groups.length === 1 ? options(groups[0]) : groups.map((s) => <optgroup key={s} label={scopes(s)}>{options(s)}</optgroup>)}
    </select>
  );
}

export function AmountInput({ value, onChange, missing = false, quiet = false, className = "", ...rest }: Field & { value: string; onChange: (typed: string) => void }) {
  const t = useTranslations("invoices.line");
  const locale = useLocale();
  return <input {...rest} aria-label={t("amount")} aria-invalid={(missing && !quiet) || undefined} data-missing={missing || undefined} inputMode="decimal" autoComplete="off" placeholder={amountPlaceholder(locale)} value={value} onChange={(e) => onChange(e.target.value)} className={`${input} !px-2 text-right tabular-nums ${missing && !quiet ? ASKS : ""} ${className}`} />;
}
