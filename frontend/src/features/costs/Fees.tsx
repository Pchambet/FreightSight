"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import CostSum, { type Fee } from "@/components/charts/CostSum";
import { btnPrimary, btnSecondary, input, label } from "@/components/layout/AppShell";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import Estimated from "@/components/shared/Estimated";
import Link from "@/components/ui/AppLink";
import { addCost, addCostCredit, deleteCost, removeCostCredit } from "@/features/actions";
import AddCostForm from "@/features/costs/AddCostForm";
import EstimateButton from "@/features/costs/EstimateButton";
import type { LandedCostReport } from "@/lib/api/client";
import type { CostScope } from "@/lib/domain";
import { amountPlaceholder, dateShort, money, parisToday, rate, ratio } from "@/lib/format";

type Cost = LandedCostReport["costs"][number];
const VAT = "IMPORT_VAT";
/** Inside a sentence: « à la valeur CIF ». */
const lower = (v: string) => v.charAt(0).toLowerCase() + v.slice(1);
const cents = (v: string | null | undefined) => Math.round(Number(v ?? 0) * 100);

/**
 * A refund entered on the cost it corrects: a credit note that came by post, a discount granted
 * afterwards. The API refuses what would make the cost wrong rather than less (more than it still
 * amounts to, another currency, the same credit note twice) and says it in the toast.
 */
function CreditForm({ cost, revalidate, onDone }: { cost: Cost; revalidate: string; onDone: () => void }) {
  const t = useTranslations("costs.ledger");
  const locale = useLocale();
  const [pending, start] = useTransition();
  const router = useRouter();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    start(async () => {
      const r = await addCostCredit(cost.id, { amount: String(f.get("amount") ?? ""), credit_number: String(f.get("credit_number") ?? ""), credit_date: String(f.get("credit_date") ?? "") }, revalidate);
      if (!r.ok) return void toast.error(r.error);
      toast.success(t("creditSaved", { amount: money(r.data.amount, r.data.currency, locale) }));
      onDone();
      router.refresh();
    });
  };
  return (
    <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-3">
      <div className="w-36">
        <label className={label} htmlFor={`credit-amount-${cost.id}`}>{t("creditAmount", { currency: cost.currency })}</label>
        <input id={`credit-amount-${cost.id}`} name="amount" required autoFocus inputMode="decimal" placeholder={amountPlaceholder(locale)} className={`${input} text-right tabular-nums`} />
      </div>
      <div className="w-40">
        <label className={label} htmlFor={`credit-number-${cost.id}`}>{t("creditNumber")}</label>
        <input id={`credit-number-${cost.id}`} name="credit_number" maxLength={64} className={input} />
      </div>
      <div>
        <label className={label} htmlFor={`credit-date-${cost.id}`}>{t("creditDate")}</label>
        <input id={`credit-date-${cost.id}`} name="credit_date" type="date" required defaultValue={parisToday()} className={input} />
      </div>
      <button type="submit" disabled={pending} className={btnPrimary}>{t("creditSubmit")}</button>
      <button type="button" disabled={pending} onClick={onDone} className={btnSecondary}>{t("creditCancel")}</button>
    </form>
  );
}

/**
 * What a container or an order was charged: one row per kind of fee, heaviest first, and behind each
 * the invoices it comes from, where one is corrected or taken away. Adding a fee is the last row.
 */
export default function Fees({ report, revalidate, scope, targetId, shipmentId, estimate = false }: { report: LandedCostReport; revalidate: string; scope: CostScope; targetId: string; shipmentId?: string | null; estimate?: boolean }) {
  const t = useTranslations("costs.ledger");
  const type = useTranslations("domain.costType");
  const method = useTranslations("domain.method");
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [toDelete, setToDelete] = useState<Cost | null>(null);
  const [crediting, setCrediting] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const currency = report.base_currency;
  const eur = (v: string | number | null | undefined) => money(v, currency, locale);

  const removeCredit = (c: Cost, creditId: string) =>
    start(async () => {
      const r = await removeCostCredit(c.id, creditId, revalidate);
      if (!r.ok) return void toast.error(r.error);
      toast.success(t("creditRemoved", { amount: money(r.data.amount, r.data.currency, locale) }));
      router.refresh();
    });
  // A split typed by hand is not part of what addCost accepts: undo is offered only when it would work.
  const remove = (c: Cost) =>
    start(async () => {
      const r = await deleteCost(c.id, revalidate);
      setToDelete(null);
      if (!r.ok) return void toast.error(r.error);
      toast.success(t("deleted"), c.allocation_method === "MANUAL" ? undefined : { action: { label: t("undo"), onClick: () => restore(c) } });
      router.refresh();
    });
  const restore = (c: Cost) =>
    start(async () => {
      const target = c.container_id ?? c.shipment_id ?? c.po_id ?? c.po_line_id;
      if (!target) return void toast.error(t("deleteFailed"));
      const r = await addCost({ scope: c.scope, target_id: target, cost_type: c.cost_type, amount: c.amount, currency: c.currency, cost_date: c.cost_date, allocation_method: c.allocation_method, fx_rate: c.fx_rate, vendor: c.vendor ?? undefined, invoice_number: c.invoice_number ?? undefined, status: c.status, revalidate });
      if (!r.ok) return void toast.error(r.error);
      toast.success(t("restored"));
      router.refresh();
    });

  const invoice = (c: Cost) => (
    <li key={c.id} className="py-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="min-w-0 flex-1 text-slate-700">
          {c.status === "ESTIMATE" ? t(c.closed_at ? "estimateClosed" : "estimate") : [c.vendor, c.invoice_number].filter(Boolean).join(" ") || t("byHand")}
          <span className="block text-sm text-slate-500">{[dateShort(c.cost_date, locale), lower(method(c.allocation_method))].join(", ")}</span>
        </span>
        <span className="text-right tabular-nums">
          {eur(c.amount_base)}
          {c.currency !== currency ? <span className="block text-sm text-slate-500">{t("foreign", { amount: money(c.amount, c.currency, locale), rate: rate(c.fx_rate, locale) })}</span> : null}
        </span>
        <span className="flex items-center gap-3">
          {/* A refund corrects money paid: an estimate has none to refund. */}
          {c.status === "ACTUAL" ? <button type="button" disabled={pending} onClick={() => setCrediting(crediting === c.id ? null : c.id)} aria-expanded={crediting === c.id} aria-label={t("creditAddLabel")} className="text-sm text-blue-700 hover:underline disabled:opacity-50">{t("creditAdd")}</button> : null}
          <button type="button" disabled={pending} onClick={(e) => { trigger.current = e.currentTarget; setToDelete(c); }} className="text-slate-500 hover:text-red-600" aria-label={t("delete")}><Trash2 className="h-4 w-4" /></button>
        </span>
      </div>
      {(c.credits ?? []).map((cr) => (
        <p key={cr.id} className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-slate-600">
          {t("creditItem", { number: cr.credit_number ?? t("creditNoNumber"), date: dateShort(cr.credit_date, locale), amount: money(cr.amount, c.currency, locale) })}
          {/* Read from a credit note: taken back by reopening that document, which says why on it. */}
          {cr.invoice_id ? <Link href={`/invoices/${cr.invoice_id}`} className="text-blue-700 hover:underline">{t("creditFromDocument")}</Link> : <button type="button" disabled={pending} onClick={() => removeCredit(c, cr.id)} className="inline-flex items-center gap-1 hover:text-red-600 disabled:opacity-50"><Undo2 className="h-3.5 w-3.5" aria-hidden />{t("creditRemove")}</button>}
        </p>
      ))}
      {crediting === c.id ? <CreditForm cost={c} revalidate={revalidate} onDone={() => setCrediting(null)} /> : null}
    </li>
  );

  const invoices = Map.groupBy(report.costs, (c) => c.cost_type as string);
  const fees = [...new Set([...Object.keys(report.by_cost_type), ...invoices.keys()])].map((code): Fee & { sort: number } => {
    const here = report.by_cost_type[code];
    const costs = invoices.get(code) ?? [];
    // An invoice shared with another container, or with an order this page does not show: its own amount is not the row's.
    const shared = here !== undefined && cents(here) !== costs.filter((c) => !c.closed_at).reduce((sum, c) => sum + cents(c.amount_base), 0);
    const vat = code === VAT;
    return {
      key: code,
      sort: vat ? -1 : Number(here ?? 0),
      name: <span className="min-w-0">{type(code as "THC")}{vat ? <span className="block text-sm font-normal text-slate-500">{t("vat")}</span> : null}</span>,
      amount: <span className={vat ? "text-slate-500" : ""}><Estimated when={costs.some((c) => c.status === "ESTIMATE" && !c.closed_at)} />{here === undefined ? "—" : eur(here)}</span>,
      weight: vat ? null : Number(here ?? 0),
      detail: costs.length ? <ul className="divide-y divide-slate-100 bg-slate-50 px-5 text-base">{shared ? <li className="py-3 text-sm text-slate-600">{t("shared", { amount: eur(here) })}</li> : null}{costs.map(invoice)}</ul> : undefined,
    };
  }).sort((a, b) => b.sort - a.sort);

  // Not loaded in any container yet: nothing of it has been received.
  const goods = report.lines.length ? (report.totals.charged_fob ?? report.totals.fob) : null;
  return (
    <div id="journal" className="scroll-mt-20">
      <CostSum
        label={t("title")}
        bought={{ name: t("bought"), amount: eur(goods) }}
        fees={fees}
        totals={report.costs.length && report.totals.landed !== null ? [{ name: t("total"), amount: <><Estimated when={Number(report.totals.estimated) > 0} />{eur(report.totals.landed)}</> }, { name: t("coefficient"), amount: ratio(report.coefficient, locale) }] : []}
      >
        <details id="ajouter-cout" className="group/add scroll-mt-20 border-t border-slate-200 print:hidden">
          <summary className="cursor-pointer list-none px-5 py-3.5 text-base font-medium text-blue-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 [&::-webkit-details-marker]:hidden">{t("add")}</summary>
          <div className="px-5 pb-5"><AddCostForm scope={scope} targetId={targetId} shipmentId={shipmentId} currency={currency} revalidate={revalidate} /></div>
        </details>
        {estimate ? <EstimateButton containerId={targetId} /> : null}
      </CostSum>
      <ConfirmDialog
        open={toDelete !== null}
        title={t("deleteConfirmTitle")}
        body={toDelete ? t("deleteConfirmBody", { type: type(toDelete.cost_type), amount: money(toDelete.amount, toDelete.currency, locale), date: dateShort(toDelete.cost_date, locale) }) : ""}
        confirmLabel={t("deleteConfirmConfirm")}
        cancelLabel={t("deleteConfirmCancel")}
        pending={pending}
        onConfirm={() => toDelete && remove(toDelete)}
        onCancel={() => setToDelete(null)}
        returnFocusRef={trigger}
      />
    </div>
  );
}
