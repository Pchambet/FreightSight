import Link from "@/components/ui/AppLink";
import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { money } from "@/lib/format";
import type { Schemas } from "@/lib/api/client";
import type { Lack } from "./Missing";

const SHOWN = 4;
type Words = Awaited<ReturnType<typeof getTranslations<"overview.todo">>>;
type Line = { key: string; href: string; text: string; late?: boolean };

/** The line that would ask again for what the page's own sentence already asks. */
const ASKED: Partial<Record<Lack, string>> = { rate: "held", held: "unspread", review: "review", invoice: "uncosted" };

/** What waits for a person, in a few words each, money first. The line itself is the way there. */
export function todoLines(o: Schemas["OverviewResponse"], t: Words, locale: string, asked: Lack | null): Line[] {
  const boxes = [...(o.at_risk ?? [])]
    .sort((a, b) => (a.last_free_day ?? "9999").localeCompare(b.last_free_day ?? "9999"))
    .map((c) => {
      const late = (c.days_over ?? 0) > 0 || c.dnd_risk === "INCURRING";
      const text = late && Number(c.amount_at_risk) > 0
        ? t("late", { container: c.container_number, amount: money(c.amount_at_risk, o.base_currency, locale) })
        : late ? t("lateDays", { container: c.container_number, days: c.days_over ?? 0 })
          : c.days_left == null ? t("exposed", { container: c.container_number })
            : t("left", { container: c.container_number, days: Math.max(c.days_left, 0) });
      return { key: c.container_id, href: `/container/${c.container_id}#suivi`, text, late };
    });
  const heldOrders = o.todo.held_orders ?? [];
  const counted = [
    { key: "review", count: o.todo.invoices_to_review, href: "/invoices?filter=review" },
    { key: "failed", count: o.todo.invoices_failed, href: "/invoices" },
    { key: "held", count: heldOrders.length, href: heldOrders.length === 1 ? `/purchase-orders/${heldOrders[0].id}#taux` : "/containers" },
    { key: "unspread", count: heldOrders.length ? 0 : (o.todo.containers_held ?? 0), href: "/containers" },
    { key: "uncosted", count: o.todo.containers_awaiting_invoice, href: "/containers?view=awaiting" },
    { key: "unloaded", count: o.todo.containers_without_loads, href: "/containers" },
    { key: "estimates", count: o.todo.estimates_awaiting_invoice, href: "/containers?view=estimated" },
  ].filter((r) => r.count > 0 && !(asked && r.key === ASKED[asked]));
  return [...boxes, ...counted.map((r) => ({ key: r.key, href: r.href, text: t(r.key as "review", { count: r.count }) }))];
}

export default async function Todo({ lines }: { lines: Line[] }) {
  const t = await getTranslations("overview.todo");
  if (!lines.length) return null;
  const line = "group flex items-center justify-between gap-6 rounded-md px-3 py-2.5 hover:bg-white/10";
  const row = (l: Line) => (
    <li key={l.key}>
      <Link href={l.href} className={line}><span className={l.late ? "text-red-300" : ""}>{l.text}</span><ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5" aria-hidden /></Link>
    </li>
  );
  return (
    <nav aria-labelledby="todo" className="text-base lg:w-96">
      <h2 id="todo" className="px-3 text-slate-300">{t("title")}</h2>
      <ul className="mt-2">{lines.slice(0, SHOWN).map(row)}</ul>
      {lines.length > SHOWN ? (
        <details>
          <summary className="cursor-pointer list-none px-3 py-2.5 text-slate-300 hover:text-white [&::-webkit-details-marker]:hidden">{t("more", { count: lines.length - SHOWN })}</summary>
          <ul>{lines.slice(SHOWN).map(row)}</ul>
        </details>
      ) : null}
    </nav>
  );
}
