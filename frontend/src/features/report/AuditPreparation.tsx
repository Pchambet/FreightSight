import Link from "@/components/ui/AppLink";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronDown } from "lucide-react";
import { skuHref } from "@/features/skus/href";
import { api, type Schemas } from "@/lib/api/client";
import { money } from "@/lib/format";

type Item = Schemas["PreparationItem"];
type Example = Schemas["PreparationExample"];

/** « 0,00 € concernés » says nothing: an amount is shown when there is money at stake. Read as text, never as a float. */
const isZero = (amount: string) => /^-?0*(\.0*)?$/.test(amount);

const EXAMPLE_HREF: Record<Example["kind"], (id: string) => string> = {
  container: (id) => `/container/${id}`,
  invoice: (id) => `/invoices/${id}`,
  purchase_order: (id) => `/purchase-orders/${id}`,
  sku: (id) => skuHref(id),
  import: (id) => `/imports#import-${id}`,
};

/**
 * What fixes a cause, as a link: the file to import, the page where the fix is made. Where the fix is
 * on one object — a container's type, its duty method — the first example is where it leads.
 */
function remedy(item: Item): { key: string; href: string } | null {
  const first = item.examples?.[0];
  const onFirst = (fallback: string) => (first ? EXAMPLE_HREF[first.kind](first.id) : fallback);
  switch (item.code) {
    case "CONTAINERS_WITHOUT_DATE":
    case "CONTAINERS_WITHOUT_ROUTE":
    case "CLOCKS_RUNNING":
      return { key: "importContainers", href: "/imports" };
    case "CONTAINERS_WITHOUT_GOODS":
      return { key: "importOrders", href: "/imports" };
    case "CONTAINERS_WITHOUT_COST":
    case "CONTAINERS_WITHOUT_FREIGHT":
      return { key: "dropInvoices", href: "/invoices#depot" };
    case "CONTAINERS_WITHOUT_DUTY":
      return { key: "importCosts", href: "/imports" };
    case "INVOICES_NOT_READ":
      return { key: "seeInvoices", href: "/invoices" };
    case "INVOICES_TO_REVIEW":
      return { key: "reviewFirst", href: first ? `/invoices/${first.id}` : "/invoices?filter=review" };
    case "COSTS_UNALLOCATED":
      // The duty rate comes with the order lines: a price list imported after them lends it to none.
      if (item.params?.reason === "MISSING_DUTY_RATE") return { key: "reimportOrdersWithRates", href: "/imports" };
      if (item.params?.reason === "NO_TARGET") return { key: "loadContainer", href: `${onFirst("/containers")}#chargements` };
      return { key: "openContainer", href: onFirst("/containers") };
    case "LINES_WITHOUT_DUTY_RATE":
      return { key: "reimportOrdersWithRates", href: "/imports" };
    case "SAME_INVOICE_TWICE":
    case "DUTY_GAP":
      return { key: "openContainer", href: onFirst("/containers") };
    case "DUTY_SPREAD_ON_CIF":
      return { key: "setTheoreticalDuty", href: onFirst("/containers") };
    case "CONTAINERS_WITHOUT_SIZE":
      return { key: "setType", href: onFirst("/containers") };
    case "COSTS_TYPED_OTHER":
      return { key: "seeCosts", href: `${onFirst("/containers")}#journal` };
    case "CREDIT_NOTES_SKIPPED":
    case "COST_ROWS_REFUSED":
      return { key: "openImport", href: onFirst("/imports") };
    case "CREDIT_NOTE_REVERSES_COST":
      return { key: "recordReversingCredit", href: `${onFirst("/containers")}#journal` };
    case "PO_SPLIT":
      return { key: "openOrder", href: onFirst("/purchase-orders") };
    case "ORDERS_WITHOUT_FX_RATE":
      // The rate is set on the order itself; each order concerned is listed beside this link.
      return { key: "setOrderRate", href: first ? `${EXAMPLE_HREF[first.kind](first.id)}#taux` : "/purchase-orders" };
    case "ORDERS_RATE_UNCONFIRMED":
      // Confirmed or corrected on the order itself; each order concerned is listed beside this link.
      return { key: "checkOrderRate", href: first ? `${EXAMPLE_HREF[first.kind](first.id)}#taux` : "/purchase-orders" };
    case "NO_SALE_PRICE":
      return { key: "importPrices", href: "/imports" };
    case "NO_ASSUMED_COEFFICIENT":
      return { key: "setCoefficient", href: "/overview" };
    default:
      return null;
  }
}

/**
 * What is still missing for a period's audit to be right — the working list, never part of the
 * document that leaves (which states only what it could not measure). What would make the audit wrong
 * comes first, then what it will not be able to say; each line says how many, how much money when
 * that means something, a few of the objects concerned, and what fixes it.
 */
export default async function AuditPreparation({ periodFrom, periodTo }: { periodFrom: string; periodTo: string }) {
  const [res, t, terr, locale] = await Promise.all([
    api.GET("/api/v1/reports/audit/preparation", { params: { query: { period_from: periodFrom, period_to: periodTo } } }),
    getTranslations("preparation"),
    getTranslations("errors"),
    getLocale(),
  ]);
  if (res.error || !res.data) return null; // the audit page says what failed; this list is an aid, not the result
  const { items, base_currency } = res.data;

  const sentence = (i: Item) => {
    const reason = i.params?.reason && terr.has(i.params.reason) ? terr(i.params.reason) : (i.params?.reason ?? "");
    return t(`code.${i.code}`, { count: i.count, reason, pct: i.params?.pct ?? "" });
  };
  const row = (i: Item) => {
    const fix = remedy(i);
    return (
      <li key={`${i.code}-${i.params?.reason ?? ""}`} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3 text-base">
        <span className="min-w-0 flex-1 basis-80 text-slate-700">
          {sentence(i)}
          {i.amount_base && !isZero(i.amount_base) ? <span className="ml-2 font-medium tabular-nums">{money(i.amount_base, base_currency, locale)}</span> : null}
          {/* A few of them to open: the count does not always count the same objects. */}
          {i.examples?.length ? <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm">{i.examples.slice(0, 3).map((e) => <Link key={e.id} href={EXAMPLE_HREF[e.kind](e.id)} className="text-blue-700 hover:underline">{e.label}</Link>)}</span> : null}
        </span>
        {fix ? <Link href={fix.href} className="font-medium text-blue-700 hover:underline">{t(`remedy.${fix.key}`)}</Link> : null}
      </li>
    );
  };
  if (!items.length) return null;
  // What would make the report wrong comes first, and is the only thing that speaks up.
  const wrong = items.filter((i) => i.severity === "blocking");
  const rest = items.filter((i) => i.severity !== "blocking");

  return (
    <details id="preparation" className="group mb-6 rounded-xl border border-slate-200 bg-white print:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 text-base [&::-webkit-details-marker]:hidden">
        <span className={wrong.length ? "font-medium text-amber-900" : "text-slate-600"}>{wrong.length ? t("wrong", { count: wrong.length }) : t("rest", { count: rest.length })}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="divide-y divide-slate-100 border-t border-slate-200">{[...wrong, ...rest].map(row)}</ul>
    </details>
  );
}
