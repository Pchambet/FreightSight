import Link from "@/components/ui/AppLink";
import { getTranslations } from "next-intl/server";
import type { Schemas } from "@/lib/api/client";
import type { PriceRow } from "./rows";

export type Lack = "price" | "rate" | "held" | "review" | "invoice";

const unrated = (o: Schemas["OverviewResponse"]) => (o.todo.held_orders?.length ? o.todo.held_orders : (o.current.orders_without_fx_rate ?? []));

/** The first thing no article can show a margin without, asked in the order the work is done. */
export function lack(rows: PriceRow[], o: Schemas["OverviewResponse"]): Lack {
  if (rows.some((r) => r.cost !== null)) return "price";
  // Charged, and the charges reach no article: for want of an exchange rate, or else of a volume.
  if (rows.every((r) => r.waiting === "rate" || r.waiting === "held")) return unrated(o).length ? "rate" : "held";
  return o.todo.invoices_to_review ? "review" : "invoice";
}

/** What stands in for the figure while there is none: one sentence, whose first words are the way to do it. */
export default async function Missing({ what, overview: o }: { what: Lack; overview: Schemas["OverviewResponse"] }) {
  const t = await getTranslations("overview.missing");
  const orders = unrated(o);
  const href = {
    price: null, // typed in the table just below
    rate: orders.length === 1 ? `/purchase-orders/${orders[0].id}#taux` : "/purchase-orders",
    held: "/containers",
    review: "/invoices?filter=review",
    invoice: "/invoices#depot",
  }[what];
  return t.rich(what, {
    count: o.todo.invoices_to_review,
    link: (chunks) => (href ? <Link href={href} className="underline underline-offset-4 hover:no-underline">{chunks}</Link> : chunks),
  });
}
