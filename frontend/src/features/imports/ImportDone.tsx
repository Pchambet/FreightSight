"use client";

import Link from "@/components/ui/AppLink";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { btnPrimary, btnSecondary } from "@/components/layout/AppShell";
import DeleteImportButton from "@/features/imports/DeleteImportButton";
import { deleteTarget } from "@/features/imports/deleteTarget";
import { importResultLine, rowsLeftOut } from "@/features/imports/importResult";
import type { ImportJobResponse } from "@/lib/api/client";

/** How many orders without a rate are named one by one; the rest are counted. */
const NAMED = 8;

/** Where what a file brought is looked at. A price list changes no screen by itself: the next file does. */
const SEE: Partial<Record<ImportJobResponse["kind"], { href: string; key: "goToOrders" | "goToContainers" | "prepareAudit" }>> = {
  PURCHASE_ORDERS: { href: "/purchase-orders", key: "goToOrders" },
  LEGACY_PO_CONTAINER: { href: "/purchase-orders", key: "goToOrders" },
  CONTAINERS: { href: "/containers", key: "goToContainers" },
  COSTS: { href: "/cost-audit", key: "prepareAudit" },
};

/**
 * What the import did, what it left out or left for somebody to settle — in amber, the orders without a
 * rate named, each a link, since each needs one — then where to look at it, and the way back: another
 * file, or deleting this import.
 */
export default function ImportDone({ job, baseCurrency }: { job: ImportJobResponse; baseCurrency: string }) {
  const t = useTranslations("importWizard.done");
  const ti = useTranslations("imports");
  const locale = useLocale();
  const router = useRouter();
  const r = job.report;
  const leftOut = rowsLeftOut(r);
  const lines: string[] = [];
  const toSettle: string[] = leftOut ? [ti("leftOut", { count: leftOut })] : [];
  if (r.invoices_matched) lines.push(t("invoicesMatched", { count: r.invoices_matched }));
  if (r.costs_skipped) lines.push(t("costsSkipped", { count: r.costs_skipped }));
  if (r.estimates_replaced) lines.push(t("estimatesReplaced", { count: r.estimates_replaced }));
  if (r.po_split) toSettle.push(t("poSplit", { count: r.po_split }));
  // A credit note that cancels a cost still counted asks for that cost to go; the others only for a look.
  const credits = r.credit_notes_skipped ?? [];
  const reversing = credits.filter((c) => c.reverses_cost_id).length;
  if (reversing) toSettle.push(t("creditReverses", { count: reversing }));
  if (credits.length > reversing) toSettle.push(t("creditNotes", { count: credits.length - reversing }));
  // An order without a rate has no value, and every charge split by value on its containers waits for it.
  const withoutRate = r.orders_without_rate ?? [];
  const see = SEE[job.kind];
  const target = deleteTarget(job);
  return (
    <div className="space-y-5 p-5 text-base">
      <div className="space-y-1">
        <p className="font-medium text-slate-900">{importResultLine(job, ti, baseCurrency, locale)}</p>
        {lines.map((l) => <p key={l} className="text-slate-700">{l}</p>)}
      </div>
      {toSettle.length || withoutRate.length ? (
        <ul className="space-y-1 text-amber-900">
          {toSettle.map((l) => <li key={l}>{l}</li>)}
          {withoutRate.length ? (
            <li>
              {t("withoutRate", { count: withoutRate.length })}{" "}
              {withoutRate.slice(0, NAMED).map((po, i) => (
                <span key={po}>{i ? ", " : ""}<Link href={`/purchase-orders?q=${encodeURIComponent(po)}`} className="font-medium underline underline-offset-2 hover:no-underline">{po}</Link></span>
              ))}
              {withoutRate.length > NAMED ? ` ${t("withoutRateMore", { count: withoutRate.length - NAMED })}` : null}
            </li>
          ) : null}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {see ? <Link href={see.href} className={btnPrimary}>{t(see.key)}</Link> : null}
        <Link href="/imports" className={see ? btnSecondary : btnPrimary}>{t("another")}</Link>
        {target ? <DeleteImportButton target={target} labelled onDeleted={() => router.push("/imports")} /> : null}
      </div>
    </div>
  );
}
