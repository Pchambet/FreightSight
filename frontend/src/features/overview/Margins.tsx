import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { btnPrimary } from "@/components/layout/AppShell";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import { FobMissingLine } from "@/features/report/FobMissing";
import { WithoutChargeLine } from "@/features/report/WithoutCharge";
import { skuHref } from "@/features/skus/href";
import { api } from "@/lib/api/client";
import { money, pct } from "@/lib/format";

const SHOWN = 8;
const th = "px-3 py-3 text-right font-medium first:pl-5 first:text-left last:pr-5";
const td = "px-3 py-3.5 text-right tabular-nums first:pl-5 first:text-left last:pr-5";

/** The question the product answers, asked first: what each article really earns, the thinnest margin on top. */
export default async function Margins() {
  const [t, locale, res] = await Promise.all([getTranslations("overview.margins"), getLocale(), api.GET("/api/v1/reports/skus", { params: { query: {} } })]);
  if (res.error || !res.data) return <ApiErrorNotice error={res.error} retryHref="/overview" />;
  const { skus, base_currency: currency } = res.data;
  if (skus.length === 0) {
    return (
      <div className="mb-6 rounded-xl border border-slate-200 bg-white px-5 py-12 text-center shadow-card">
        <p className="text-slate-600">{t("empty")}</p>
        <Link href="/start" className={`${btnPrimary} mt-4`}>{t("first")}</Link>
      </div>
    );
  }
  // An article with no sale price has no margin to rank: it comes after, with the price to add.
  const rank = (margin: string | null) => (margin === null ? Infinity : Number(margin));
  const shown = [...skus].sort((a, b) => rank(a.margin_pct) - rank(b.margin_pct) || Number(b.landed ?? 0) - Number(a.landed ?? 0)).slice(0, SHOWN);

  return (
    <div className="mb-6 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card">
      <table className="min-w-full text-base">
        <thead className="border-b border-slate-200 text-sm text-slate-600">
          <tr>
            <th scope="col" className={th}>{t("article")}</th>
            <th scope="col" className={`${th} hidden sm:table-cell`}>{t("bought")}</th>
            <th scope="col" className={th}>{t("costs")}</th>
            <th scope="col" className={`${th} hidden sm:table-cell`}>{t("sold")}</th>
            <th scope="col" className={th}>{t("margin")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {shown.map((s) => {
            // Bought and landed over the same goods: those whose container carries a charge.
            const counted = Number(s.charged_quantity ?? 0) > 0 && s.containers_without_charge > 0;
            const waiting = s.unit_landed === null && !s.fob_missing && !s.containers_held;
            return (
            <tr key={s.sku} className="hover:bg-slate-50">
              <td className={`${td} max-w-56 sm:max-w-md`}><Link href={skuHref(s.sku)} className="font-medium text-slate-900 hover:text-blue-700 hover:underline [overflow-wrap:anywhere]">{s.description || s.sku}</Link>
                {s.has_estimates ? <span className="ml-2 rounded bg-violet-50 px-1.5 py-0.5 text-xs font-medium text-violet-800 ring-1 ring-inset ring-violet-600/20">{t("estimated")}</span> : null}
                {s.fob_missing ? <FobMissingLine /> : null}
                {waiting ? null : <WithoutChargeLine of={s} />}
              </td>
              <td className={`${td} hidden text-slate-600 sm:table-cell`}>{money(counted ? s.unit_charged_fob ?? null : s.unit_fob, currency, locale)}</td>
              <td className={td}>{waiting ? <span className="text-sm text-slate-600">{t("unknown")}</span> : money(s.unit_landed, currency, locale)}</td>
              <td className={`${td} hidden text-slate-600 sm:table-cell`}>{s.sale_price === null ? "—" : money(s.sale_price, s.sale_currency ?? currency, locale)}</td>
              <td className={td}>
                {s.sale_price === null ? (
                  <Link href={`${skuHref(s.sku)}#fiche`} className="text-sm text-blue-700 hover:underline">{t("noPrice")}</Link>
                ) : s.sale_currency && s.sale_currency !== currency ? (
                  <span className="text-sm text-slate-600">{t("otherCurrency", { currency })}</span>
                ) : s.margin_unit === null || s.margin_pct === null ? "—" : (
                  <span className={Number(s.margin_unit) < 0 ? "text-red-700" : "text-slate-900"}><strong className="font-semibold">{money(s.margin_unit, currency, locale)}</strong><span className="ml-2 inline-block w-12 text-sm">{pct(s.margin_pct, locale, 0)}</span></span>
                )}
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
      {skus.length > SHOWN ? <p className="border-t border-slate-100 px-5 py-3 text-sm"><Link href="/skus" className="text-blue-700 hover:underline">{t("all", { count: skus.length })}</Link></p> : null}
    </div>
  );
}
