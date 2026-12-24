"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import Link from "@/components/ui/AppLink";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { btnPrimary, btnSecondary } from "@/components/layout/AppShell";
import { approveInvoice, correctInvoiceLines, rejectInvoice, retryInvoice, typeInvoiceCharges, type ActionResult, type ConfirmInvoiceResult } from "@/features/actions";
import { openHeaderEditor } from "@/features/invoices/InvoiceHeaderEditor";
import { formatInvoiceNote } from "@/features/invoices/lineNotes";
import { hasTargets, headerOf, isDuplicate, isIncomplete, keptLines, refundCosts, shownType, type LineDecision, type Targets, type TypedCharge, type TypedHeader } from "@/features/invoices/lines";
import LinesForm from "@/features/invoices/LinesForm";
import ReadLines from "@/features/invoices/ReadLines";
import TypedCharges from "@/features/invoices/TypedCharges";
import type { InvoiceLineResponse, InvoiceResponse } from "@/lib/api/client";
import type { CostType } from "@/lib/domain";

const main = `${btnPrimary} !px-6 !py-3`;
const quiet = "text-base text-slate-600 disabled:opacity-50";

export default function ReviewPanel({ invoice, targets }: { invoice: InvoiceResponse; targets: Targets }) {
  const t = useTranslations("invoices.detail");
  const noteT = useTranslations("invoices.lineNotes");
  const types = useTranslations("domain.costType");
  const locale = useLocale();
  const router = useRouter();
  const [busy, start] = useTransition();
  // A choice shows at once, and goes back to what is saved if saving it fails.
  const [lines, foresee] = useOptimistic(invoice.lines ?? [], (now: InvoiceLineResponse[], said: LineDecision[]) =>
    now.map((l) => {
      const d = said.find((x) => x.id === l.id);
      return { ...l, ...d, billed_since: l.billed_since && d?.accepted === undefined } as InvoiceLineResponse;
    }));
  // The fields come out only for what has to be put right: a reading is read, not filled in.
  const [editing, setEditing] = useState(false);
  // Set after INVOICE_ALREADY_RECORDED: the sentence naming what already carries this invoice. The
  // way past it is its own button, never the main one: saying "it is another invoice" is a decision
  // about money, made in front of what it would count twice.
  // Both are about one header, and mean nothing once the number or the forwarder has been corrected.
  const [refused, setRefused] = useState<{ header: string; sentence: string; forceable: boolean } | null>(null);
  const [notTheSame, setNotTheSame] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  const header = headerOf(invoice);
  const recorded = refused?.header === header ? refused : null;
  const kept = keptLines(lines, invoice.decided);
  const billed = lines.filter(isDuplicate).map((l) => l.id);
  const refunds = refundCosts(lines);
  const open = invoice.status === "NEEDS_REVIEW" || invoice.status === "FAILED";
  const reading = invoice.status === "UPLOADED" || invoice.status === "EXTRACTING";
  // A box nobody has recorded yet becomes an arrival. A credit note, or an invoice for several boxes,
  // is none: /start would send it back here.
  const newBox = lines.length > 0 && lines.every((l) => !l.target_id) && !invoice.credit_note && !invoice.notes?.includes("@multi_container");
  const kind = invoice.credit_note ? "credit" : "invoice";

  const settle = (r: ConfirmInvoiceResult) => {
    if (!r.ok) {
      if (r.code === "INVOICE_ALREADY_RECORDED") setRefused({ header: r.header ?? header, sentence: r.error, forceable: r.forceable !== false });
      else toast.error(r.error, { duration: 10000 });
      return;
    }
    setRefused(null);
    setNotTheSame(null); // said once, for this confirmation: reopened, the invoice is asked again
    toast.dismiss(); // the refusal this one answers
    // What the confirmation did not decide, or went past. A line counted although already billed was
    // the person's own gesture a moment ago: the history keeps it, nobody needs it repeated.
    const said = r.data.notes.filter((n) => !n.startsWith("@forced_duplicate|")).map((n) => formatInvoiceNote(n, noteT, (k) => types(k as CostType), locale, invoice.currency ?? "EUR")).join(" ");
    // A credit note creates no cost: it says how many it reduced instead of « no cost created ».
    const done = [r.data.costsCreated || !r.data.creditsCreated ? t("confirmed", { count: r.data.costsCreated }) : null, r.data.creditsCreated ? t("creditsConfirmed", { count: r.data.creditsCreated }) : null].filter(Boolean).join(" · ");
    toast.success(done, said ? { description: said, duration: 10000 } : undefined);
  };

  const approve = (forceRecorded: boolean) => {
    if (lines.some((l) => kept.has(l.id) && isIncomplete(l, refunds.get(l.id)))) {
      const missing = panel.current?.querySelector<HTMLElement>('[data-missing="true"]');
      return missing ? missing.focus() : setEditing(true);
    }
    start(async () => {
      const said = lines.map((l) => ({ id: l.id, accepted: kept.has(l.id), ...(kept.has(l.id) && !l.cost_type ? { cost_type: shownType(l) } : {}) }));
      settle(await approveInvoice(invoice.id, said, billed.filter((id) => kept.has(id)), forceRecorded));
    });
  };
  const save = (decisions: LineDecision[]) =>
    start(async () => {
      foresee(decisions);
      const r = await correctInvoiceLines(invoice.id, { lines: decisions }, billed);
      if (!r.ok) toast.error(r.error);
    });
  const correct = (decisions: LineDecision[], added: TypedCharge[]) =>
    start(async () => {
      const r = await correctInvoiceLines(invoice.id, { lines: decisions, added }, billed);
      if (!r.ok) return void toast.error(r.error);
      setEditing(false);
    });
  const type = (said: TypedHeader, charges: TypedCharge[]) => start(async () => settle(await typeInvoiceCharges(invoice.id, said, charges)));
  const run = (act: (id: string) => Promise<ActionResult<null>>, done: string) =>
    start(async () => {
      const r = await act(invoice.id);
      if (!r.ok) return void toast.error(r.error);
      toast.success(done);
      setEditing(false);
      router.refresh();
    });
  const reject = () => run(rejectInvoice, t("rejected", { kind }));
  const retry = () => run(retryInvoice, t("retried"));

  const spinner = busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null;
  const createArrival = (style: string) => <Link href={`/start?invoice=${invoice.id}`} className={style}>{t("createArrival")}</Link>;
  const rejectQuietly = <button type="button" disabled={busy} onClick={reject} className={`${quiet} ml-auto hover:text-red-700`}>{t("reject")}</button>;

  if (!lines.length) {
    if (!open) return <p role={reading ? "status" : undefined} className="flex items-center gap-3 px-5 py-6 text-lg">{reading ? <Loader2 className="h-5 w-5 animate-spin text-blue-600" aria-hidden /> : null}{t(reading ? "reading" : "noLines")}</p>;
    const scan = invoice.failure === "NO_TEXT_LAYER";
    return (
      <TypedCharges
        invoice={invoice}
        scan={scan}
        targets={targets}
        busy={busy}
        onSubmit={type}
        footer={(hasTarget) => (
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 px-5 py-4">
            {hasTargets(targets) ? <button type="submit" disabled={busy} className={main}>{spinner}{t("approve")}</button> : null}
            {hasTarget ? null : createArrival(hasTargets(targets) ? btnSecondary : main)}
            {rejectQuietly}
            {/* A scan reads the same way twice. */}
            {scan ? null : <button type="button" disabled={busy} onClick={retry} className={`${quiet} hover:text-slate-900`}>{t("retry")}</button>}
          </div>
        )}
      />
    );
  }
  if (!open) return <ReadLines invoice={invoice} lines={lines} targets={targets} />;
  if (editing) return <LinesForm lines={lines} kept={kept} targets={targets} currency={invoice.currency ?? lines[0].currency} busy={busy} onSave={correct} onCancel={() => setEditing(false)} onRetry={retry} />;
  return (
    <div ref={panel}>
      <ReadLines invoice={invoice} lines={lines} targets={targets} busy={busy} onSave={save} />
      {recorded ? (
        <div role="alert" className="mx-5 mb-4 space-y-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-base text-amber-950">
          <p>{recorded.sentence}</p>
          {/* A number or forwarder the reader got wrong is the usual cause, and the way out when the
              refusal cannot be forced: correct the header from the PDF, then approve again. */}
          <button type="button" onClick={() => openHeaderEditor(invoice.id, (href) => router.push(href))} className="block text-blue-700 underline underline-offset-2 hover:no-underline">{t("fixHeader")}</button>
          {recorded.forceable ? <button type="button" disabled={busy} onClick={() => { setNotTheSame(header); approve(true); }} className={btnSecondary}>{t("notTheSame")}</button> : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 px-5 py-4">
        {/* Everything on it already billed: there is nothing left to approve, and that is the answer. */}
        {!kept.size ? <button type="button" disabled={busy} onClick={reject} className={main}>{spinner}{t("reject")}</button> : newBox ? createArrival(main) : <button type="button" disabled={busy} onClick={() => approve(notTheSame === header)} className={main}>{spinner}{t("approve")}</button>}
        <button type="button" disabled={busy} onClick={() => setEditing(true)} className={btnSecondary}>{t("correct")}</button>
        {kept.size ? rejectQuietly : null}
      </div>
    </div>
  );
}
