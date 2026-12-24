import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "@/components/ui/AppLink";
import { btnPrimary, btnSecondary } from "@/components/layout/AppShell";
import Breadcrumb from "@/components/shared/Breadcrumb";
import AutoRefresh from "@/features/invoices/AutoRefresh";
import { containerLinksFromLines } from "@/features/invoices/containerLinks";
import InvoiceHeaderEditor from "@/features/invoices/InvoiceHeaderEditor";
import { formatInvoiceNote } from "@/features/invoices/lineNotes";
import RejectedInvoiceActions from "@/features/invoices/RejectedInvoiceActions";
import ReopenConfirmedAction from "@/features/invoices/ReopenConfirmedAction";
import type { Targets } from "@/features/invoices/lines";
import ReviewPanel from "@/features/invoices/ReviewPanel";
import { api, type InvoiceResponse } from "@/lib/api/client";
import { dateShort, money } from "@/lib/format";

type Params = { params: Promise<{ id: string }> };

/** Read once for the page and its title. */
const load = cache(async (id: string): Promise<{ invoice: InvoiceResponse; targets: Targets } | null> => {
  const r = await api.GET("/api/v1/invoices/{invoice_id}", { params: { path: { invoice_id: id } } });
  if (r.response.status === 404 || r.response.status === 422 || !r.data) return null;
  const [c, p, s] = await Promise.all([api.GET("/api/v1/containers"), api.GET("/api/v1/purchase-orders"), api.GET("/api/v1/shipments")]);
  const targets: Targets = {
    SHIPMENT: (s.data ?? []).map((x) => ({ id: x.id, label: x.reference })),
    CONTAINER: (c.data ?? []).map((x) => ({ id: x.id, label: x.container_number })),
    PO: (p.data ?? []).map((x) => ({ id: x.id, label: x.po_number })),
    PO_LINE: [],
  };
  return { invoice: r.data, targets };
});

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const data = await load(id).catch(() => null);
  const t = await getTranslations("invoices");
  if (!data) return { title: t("title") };
  // One document per tab, so the singular: « Facture MHL-26-0571 », « Avoir … » for a credit note.
  const kind = data.invoice.credit_note ? "credit" : "invoice";
  return { title: t("detail.pageTitle", { kind, number: data.invoice.invoice_number ?? "" }).trim() };
}

export default async function InvoicePage({ params }: Params) {
  const { id } = await params;
  const data = await load(id);
  if (!data) notFound();
  const { invoice, targets } = data;
  const lines = invoice.lines ?? [];
  // Charges that reach the total the invoice prints are in its currency, whatever their wording quotes:
  // a freight quoted in dollars and billed in euros is every forwarder's invoice, and no question.
  const notes = (invoice.notes ?? []).filter((n) => !(invoice.adds_up && n.startsWith("@currency_guess|")));
  const [t, noteT, costType, locale, waitingRes] = await Promise.all([
    getTranslations("invoices.detail"),
    getTranslations("invoices.lineNotes"),
    getTranslations("domain.costType"),
    getLocale(),
    api.GET("/api/v1/invoices", { params: { query: { invoice_status: "NEEDS_REVIEW" } } }),
  ]);
  const inProgress = invoice.status === "UPLOADED" || invoice.status === "EXTRACTING";
  const isPdf = (invoice.filename ?? "").toLowerCase().endsWith(".pdf");
  const continueContainers = invoice.status === "CONFIRMED" ? containerLinksFromLines(lines, targets) : [];
  // The other invoices waiting for review, in the order they were dropped: the next one is the first
  // dropped after this one — a batch is walked through in its own order — then back to the oldest.
  const waiting = (waitingRes.data ?? []).filter((i) => i.id !== invoice.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const next = waiting.find((i) => i.created_at > invoice.created_at) ?? waiting[0];
  // Costs, not lines: lines of one type on one target and currency become one cost, which each of
  // them points to (freight + bunker surcharge on one container).
  const confirmedCostCount = new Set(lines.map((l) => l.cost_id).filter(Boolean)).size;
  // A credit note creates no cost: it reduces costs already invoiced, each one named on its lines. An
  // invoice can too, with a discount that has no charge of its type beside it.
  const creditedCostCount = new Set(lines.map((l) => (l.refund ? l.credit_cost_id : null)).filter(Boolean)).size;

  return (
    <>
      {inProgress ? <AutoRefresh reading={invoice.id} /> : null}
      <Breadcrumb
        backHref="/invoices"
        backLabel={t("back")}
        current={invoice.invoice_number ?? invoice.vendor ?? invoice.filename ?? invoice.id.slice(0, 8)}
      />
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold [overflow-wrap:anywhere]">{invoice.vendor ?? invoice.filename ?? "—"} <span className="font-normal text-slate-600">{invoice.invoice_number ?? ""}</span></h1>
          <p className="mt-1 text-base text-slate-600">{[invoice.invoice_date ? dateShort(invoice.invoice_date, locale) : null, invoice.total_amount && invoice.currency ? `${money(invoice.total_amount, invoice.currency, locale)} ${t("total")}` : null].filter(Boolean).join(" · ")}</p>
          {/* What the reader took from the header, put right from the PDF before confirming. Where nothing
              was read, it is typed with the charges. */}
          {(invoice.status === "NEEDS_REVIEW" || invoice.status === "FAILED") && lines.length ? (
            <InvoiceHeaderEditor invoiceId={invoice.id} vendor={invoice.vendor} invoiceNumber={invoice.invoice_number} invoiceDate={invoice.invoice_date} />
          ) : null}
        </div>
        {/* Once decided, the way on: the next one to look at, or what this one has just changed. */}
        {invoice.status === "CONFIRMED" ? (
          <div className="flex flex-wrap items-center gap-2">
            <ReopenConfirmedAction invoiceId={invoice.id} costsCreated={confirmedCostCount} costsCredited={creditedCostCount} creditNote={invoice.credit_note} />
            {continueContainers.length === 1 ? <Link href={`/container/${continueContainers[0].id}`} className={next ? btnSecondary : btnPrimary}>{t("seeContainer")}</Link> : null}
            {next ? <Link prefetch href={`/invoices/${next.id}`} className={btnPrimary}>{t("next", { count: waiting.length })}</Link> : continueContainers.length !== 1 ? <Link href="/overview" className={btnPrimary}>{t("seeMargins")}</Link> : null}
          </div>
        ) : null}
      </header>

      {/* A document never read says so where its charges are typed. invoice.error is the extractor's own
          failure detail, in English and without a code: never shown verbatim to a DAF. */}
      {invoice.status === "FAILED" && lines.length ? <p role="note" className="mb-6 rounded-xl bg-amber-100 px-5 py-4 text-base text-amber-950">{t("readAgainFailed")}</p> : null}
      {invoice.status === "REJECTED" ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 text-amber-950 text-sm px-4 py-4 mb-6">
          <p>{t("rejectedBanner", { kind: invoice.credit_note ? "credit" : "invoice" })} {t("rejectedHint")}</p>
          <RejectedInvoiceActions invoiceId={invoice.id} hasLines={lines.length > 0} />
        </div>
      ) : null}
      {invoice.status === "NEEDS_REVIEW" && invoice.confidence_band === "LOW" ? <p role="note" className="mb-6 rounded-xl bg-amber-100 px-5 py-4 text-base text-amber-950">{t("unsure")}</p> : null}
      {notes.length ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-sm px-4 py-3 mb-6">
          {/* A credit note is recognised by its heading and by its total: said once. */}
          <ul className="space-y-0.5">{[...new Set(notes.map((n) => formatInvoiceNote(n, noteT, (k) => costType(k as never), locale, invoice.currency ?? "EUR")))].map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div id="lignes" className="scroll-mt-20 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <ReviewPanel invoice={invoice} targets={targets} />
        </div>
        {/* A phone does not show a PDF inside a page: it opens it. */}
        {isPdf ? <a href={`/api/invoices/${invoice.id}/document`} target="_blank" className={`${btnSecondary} justify-self-start md:hidden`}>{t("openDocument")}</a> : null}
        <div className={`overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${isPdf ? "max-md:hidden" : ""}`}>
          {isPdf ? (
            <iframe title={t("document")} src={`/api/invoices/${invoice.id}/document#navpanes=0&view=FitH`} className="h-[78vh] w-full" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/invoices/${invoice.id}/document`} alt={invoice.filename ?? t("document")} className="w-full" />
          )}
        </div>
      </div>
    </>
  );
}
