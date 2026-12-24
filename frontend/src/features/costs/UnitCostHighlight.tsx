import Link from "@/components/ui/AppLink";
import { getLocale, getTranslations } from "next-intl/server";
import Estimated from "@/components/shared/Estimated";
import { FobMissingLine } from "@/features/report/FobMissing";
import { WithoutChargeLine } from "@/features/report/WithoutCharge";
import { skuHref } from "@/features/skus/href";
import type { LandedCostReport } from "@/lib/api/client";
import { money, qty } from "@/lib/format";

const cents = (amount: number) => Math.round(amount * 100);

/** What each article cost, bought then real: what a container or an order is opened for. */
export default async function UnitCostHighlight({ report }: { report: LandedCostReport }) {
  const [t, locale] = await Promise.all([getTranslations("unitCostHighlight"), getLocale()]);
  if (report.lines.length === 0) return null;
  // With one order, its missing rate is said once, above.
  const orders = new Set(report.lines.map((ln) => ln.po_id)).size;
  const say = (n: number | null) => money(n, report.base_currency, locale);

  return (
    <section id="couts-unitaires" className="scroll-mt-20 overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-base">
        <thead className="border-b border-slate-200 text-sm text-slate-600">
          <tr>
            <th scope="col" className="py-3 pl-5 pr-3 text-left font-medium">{t("article")}</th>
            <th scope="col" className="hidden px-3 py-3 text-right font-medium sm:table-cell">{t("quantity")}</th>
            <th scope="col" className="hidden px-3 py-3 text-right font-medium sm:table-cell">{t("bought")}</th>
            <th scope="col" className="hidden px-3 py-3 text-right font-medium sm:table-cell">{t("fees")}</th>
            <th scope="col" className="py-3 pl-3 pr-5 text-right font-medium">{t("cost")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {report.lines.map((ln) => {
            // An order with no exchange rate has no value, so no unit cost; and with no charge on its
            // container, a line's "landed" cost is its purchase price: not a figure to sell from.
            const bought = ln.fob !== null && Number(ln.quantity) > 0 ? Number(ln.fob) / Number(ln.quantity) : null;
            const cost = ln.without_charge || ln.unit_landed_cost === null ? null : Number(ln.unit_landed_cost);
            const name = ln.description || ln.sku || "—";
            return (
              <tr key={ln.load_id} className="h-13 hover:bg-slate-50">
                <td className="py-2 pl-5 pr-3 font-medium text-slate-900 [overflow-wrap:anywhere]">{ln.sku ? <Link href={skuHref(ln.sku)} className="hover:text-blue-700">{name}</Link> : name}</td>
                <td className="hidden px-3 text-right tabular-nums text-slate-600 sm:table-cell">{qty(ln.quantity, locale)}</td>
                <td className="hidden px-3 text-right tabular-nums text-slate-600 sm:table-cell">{say(bought)}</td>
                <td className="hidden px-3 text-right tabular-nums text-slate-600 sm:table-cell">{bought === null || cost === null ? "—" : say((cents(cost) - cents(bought)) / 100)}</td>
                <td className="py-2 pl-3 pr-5 text-right font-semibold tabular-nums text-slate-900">
                  <Estimated when={cost !== null && Number(ln.estimated) > 0} />{say(cost)}
                  {ln.fob === null ? (orders > 1 ? <FobMissingLine href={`/purchase-orders/${ln.po_id}#taux`} /> : null) : ln.charges_held ? <WithoutChargeLine box={ln} /> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
