"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { btnPrimary, btnSecondary, input, label } from "@/components/layout/AppShell";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { addRateCard, deleteRateCard, updateRateCard } from "@/features/actions";
import type { RateCard } from "@/lib/api/client";
import { COST_TYPES, RATE_BASES, type CostType, type RateBasis } from "@/lib/domain";
import { money, pct } from "@/lib/format";

/** A starting point for the empty state: round numbers, clearly marked as examples. */
const EXAMPLE_RATE_CARDS: { cost_type: CostType; scope: "CONTAINER"; basis: RateBasis; amount: string }[] = [
  { cost_type: "OCEAN_FREIGHT", scope: "CONTAINER", basis: "FLAT", amount: "800.00" },
  { cost_type: "THC", scope: "CONTAINER", basis: "FLAT", amount: "250.00" },
  { cost_type: "DEMURRAGE", scope: "CONTAINER", basis: "FLAT", amount: "65.00" },
];

type Draft = { id: string; basis: RateBasis; amount: string; currency: string; hs_code: string; notes: string };

/** A stored price as a person types it: « 800.0000 » is 800,00 and « 2.7500 » is 2,75 in French. */
function typed(amount: string, locale: string): string {
  const [whole, digits = ""] = amount.split(".");
  const kept = digits.replace(/0+$/, "").padEnd(2, "0");
  return `${whole}${locale === "fr" ? "," : "."}${kept}`;
}

export default function RateCards({ cards, currency }: { cards: RateCard[]; currency: string }) {
  const t = useTranslations("rateCards");
  const typeLabel = useTranslations("domain.costType");
  const scopeLabel = useTranslations("domain.costScope");
  const locale = useLocale();
  const [pending, start] = useTransition();
  const [toDelete, setToDelete] = useState<RateCard | null>(null);
  // One card at a time is open for editing, in its own row: the amounts of the example cards are
  // meant to be replaced by the importer's own, and deleting then re-adding a card was the only way.
  const [draft, setDraft] = useState<Draft | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const router = useRouter();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    start(async () => {
      const r = await addRateCard({
        cost_type: String(f.get("cost_type")) as CostType,
        scope: String(f.get("scope")) as "CONTAINER" | "SHIPMENT",
        basis: String(f.get("basis")) as RateBasis,
        amount: String(f.get("amount") ?? ""),
        currency: String(f.get("currency") ?? currency),
        hs_code: String(f.get("hs_code") ?? "") || undefined,
        notes: String(f.get("notes") ?? "") || undefined,
      });
      if (!r.ok) return void toast.error(r.error);
      toast.success(t("added"));
      formRef.current?.reset();
      router.refresh();
    });
  };
  const remove = (id: string) =>
    start(async () => {
      const r = await deleteRateCard(id);
      setToDelete(null);
      if (!r.ok) return void toast.error(r.error);
      toast.success(t("deleted"));
      router.refresh();
    });
  const edit = (c: RateCard) =>
    setDraft({ id: c.id, basis: c.basis, amount: typed(c.amount, locale), currency: c.currency, hs_code: c.hs_code ?? "", notes: c.notes ?? "" });
  const save = () => {
    if (!draft) return;
    start(async () => {
      const r = await updateRateCard(draft.id, draft);
      if (!r.ok) return void toast.error(r.error);
      toast.success(t("updated"));
      setDraft(null);
      router.refresh();
    });
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); save(); }
    if (e.key === "Escape") setDraft(null);
  };
  const addExamples = () =>
    start(async () => {
      for (const example of EXAMPLE_RATE_CARDS) {
        const r = await addRateCard({ ...example, currency, notes: t("exampleNote") });
        if (!r.ok) return void toast.error(t("exampleFailed"));
      }
      toast.success(t("exampleAdded"));
      router.refresh();
    });
  const amountLabel = (c: RateCard) => (c.basis === "PCT_OF_FOB" ? pct(c.amount, locale) : money(c.amount, c.currency, locale));

  /** « 85,00 € par jour », « 12,00 € par m³ »: what it is a price of, unless it is the whole box. */
  const per = (c: RateCard) => (c.cost_type === "DEMURRAGE" ? t("per.DAY") : c.scope === "SHIPMENT" && c.basis === "FLAT" ? t("per.SHIPMENT") : c.basis === "FLAT" || c.basis === "PCT_OF_FOB" ? "" : t(`per.${c.basis}`));
  const cell = "px-3 py-3 first:pl-5 last:pr-5";

  return (
    <>
    {cards.length ? (
      <table className="w-full text-base">
        <tbody className="divide-y divide-slate-100">
          {cards.map((c) => draft?.id === c.id ? (
            <tr key={c.id} className="bg-slate-50" onKeyDown={onKey}>
              <td className={cell}>{typeLabel(c.cost_type)}</td>
              <td className={cell}>
                <div className="flex flex-wrap justify-end gap-2">
                  <input aria-label={t("amount")} autoFocus inputMode="decimal" className={`${input} !w-28 text-right tabular-nums`} value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
                  <input aria-label={t("currency")} maxLength={3} className={`${input} !w-20 uppercase`} value={draft.currency} onChange={(e) => setDraft({ ...draft, currency: e.target.value })} />
                  <select aria-label={t("basis")} className={`${input} !w-auto`} value={draft.basis} onChange={(e) => setDraft({ ...draft, basis: e.target.value as RateBasis })}>{RATE_BASES.map((b) => <option key={b} value={b}>{t(`basisLabel.${b}`)}</option>)}</select>
                  {c.cost_type === "CUSTOMS_DUTY" || c.hs_code ? <input aria-label={t("hsCode")} placeholder={t("hsCode")} maxLength={12} className={`${input} !w-40`} value={draft.hs_code} onChange={(e) => setDraft({ ...draft, hs_code: e.target.value })} /> : null}
                </div>
              </td>
              <td className={`${cell} w-24`}>
                <div className="flex justify-end gap-3">
                  <button type="button" onClick={save} disabled={pending} className="text-slate-700 hover:text-emerald-700" aria-label={t("save")} title={t("save")}><Check className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setDraft(null)} disabled={pending} className="text-slate-500 hover:text-slate-900" aria-label={t("cancel")} title={t("cancel")}><X className="w-4 h-4" /></button>
                </div>
              </td>
            </tr>
          ) : (
            <tr key={c.id}>
              <td className={cell}>{typeLabel(c.cost_type)}{c.hs_code ? <span className="ml-2 text-sm text-slate-500">{c.hs_code}</span> : null}</td>
              <td className={`${cell} text-right tabular-nums`}><span className="font-medium">{amountLabel(c)}</span>{per(c) ? <span className="text-slate-600"> {per(c)}</span> : null}</td>
              <td className={`${cell} w-24`}>
                <div className="flex justify-end gap-3">
                  <button type="button" onClick={() => edit(c)} disabled={pending} className="text-slate-500 hover:text-slate-900" aria-label={t("edit")} title={t("edit")}><Pencil className="w-4 h-4" /></button>
                  <button type="button" onClick={(e) => { lastTriggerRef.current = e.currentTarget; setToDelete(c); }} disabled={pending} className="text-slate-500 hover:text-red-600" aria-label={t("deleteConfirmTitle")}><Trash2 className="w-4 h-4" /></button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    ) : <div className="px-5 pt-5"><button type="button" onClick={addExamples} disabled={pending} className={btnSecondary}>{t("example")}</button></div>}
    <details className={cards.length ? "border-t border-slate-200" : ""}>
      <summary className="cursor-pointer list-none px-5 py-3.5 text-base font-medium text-blue-700 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">{t("add")}</summary>
      <form ref={formRef} onSubmit={submit} className="grid max-w-3xl items-end gap-4 px-5 pb-5 sm:grid-cols-3">
        <div><label className={label} htmlFor="rc-type">{t("costType")}</label><select id="rc-type" name="cost_type" className={input} defaultValue="OCEAN_FREIGHT">{COST_TYPES.map((c) => <option key={c} value={c}>{typeLabel(c)}</option>)}</select></div>
        <div><label className={label} htmlFor="rc-amount">{t("amount")}</label><input id="rc-amount" name="amount" inputMode="decimal" required className={`${input} text-right tabular-nums`} /></div>
        <div><label className={label} htmlFor="rc-cur">{t("currency")}</label><input id="rc-cur" name="currency" defaultValue={currency} maxLength={3} className={`${input} uppercase`} /></div>
        <div><label className={label} htmlFor="rc-basis">{t("basis")}</label><select id="rc-basis" name="basis" className={input} defaultValue="FLAT">{RATE_BASES.map((b) => <option key={b} value={b}>{t(`basisLabel.${b}`)}</option>)}</select></div>
        <div><label className={label} htmlFor="rc-scope">{t("scope")}</label><select id="rc-scope" name="scope" className={input} defaultValue="CONTAINER"><option value="CONTAINER">{scopeLabel("CONTAINER")}</option><option value="SHIPMENT">{scopeLabel("SHIPMENT")}</option></select></div>
        <div><label className={label} htmlFor="rc-hs">{t("hsCode")}</label><input id="rc-hs" name="hs_code" maxLength={12} className={input} /></div>
        <button type="submit" disabled={pending} className={`${btnPrimary} justify-self-start`}>{t("submit")}</button>
      </form>
    </details>
    <ConfirmDialog
      returnFocusRef={lastTriggerRef}
      open={toDelete !== null}
      title={t("deleteConfirmTitle")}
      body={toDelete ? t("deleteConfirmBody", { type: typeLabel(toDelete.cost_type), amount: amountLabel(toDelete) }) : ""}
      confirmLabel={t("deleteConfirmConfirm")}
      cancelLabel={t("deleteConfirmCancel")}
      pending={pending}
      onConfirm={() => toDelete && remove(toDelete.id)}
      onCancel={() => setToDelete(null)}
    />
    </>
  );
}
