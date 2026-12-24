"use client";

import { useLocale, useTranslations } from "next-intl";
import { money, pct } from "@/lib/format";
import type { Preview } from "./model";

const BASE = "EUR";

/** The answer, largest figure first: what the usual coefficient forgets, else what the box earns. */
export default function Result({ result, coefficient, onCoefficient, children }: { result: Preview | null; coefficient: string; onCoefficient: (typed: string) => void; children: React.ReactNode }) {
  const t = useTranslations("arrival.result");
  const locale = useLocale();
  const whole = (n: string | number) => new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: BASE, maximumFractionDigits: 0 }).format(Number(n));
  const ratio = (n: string) => new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n));
  const forgotten = result?.forgotten ? Math.round(Number(result.forgotten)) : 0;
  const headline = !result
    ? null
    : forgotten !== 0
      ? { figure: whole(Math.abs(forgotten)), words: t(forgotten > 0 ? "forgotten" : "tooMuch") }
      : result.margin !== null
        ? { figure: whole(result.margin), words: t("margin") }
        : { figure: result.coefficient ? ratio(result.coefficient) : whole(result.fees), words: t(result.coefficient ? "coefficient" : "fees") };

  return (
    <section aria-label={t("label")} className="bg-navy-900 p-6 text-white sm:p-8">
      <div aria-live="polite" data-testid="arrival-result">
        {!result || !headline ? (
          <p className="text-xl leading-snug">{t("empty")}</p>
        ) : (
          <>
            <p className="font-display text-[clamp(3rem,12vw,4.75rem)] leading-none figure-proportional">{headline.figure}</p>
            <p className="mt-3 text-xl leading-snug">{headline.words}</p>
            <ul className="mt-8 space-y-6">
              {result.goods.map((g, i) => (
                <li key={i}>
                  <p className="text-base text-slate-200 [overflow-wrap:anywhere]">{g.label}</p>
                  <div className="mt-1 grid grid-cols-2 gap-4">
                    <p><span className="block font-display text-3xl leading-tight figure-proportional">{money(g.unit_landed, BASE, locale)}</span><span className="text-base text-slate-200">{t("costs", { price: money(g.unit_price, BASE, locale) })}</span></p>
                    {g.unit_margin !== null && g.margin_pct !== null ? (
                      <p><span className={`block font-display text-3xl leading-tight figure-proportional ${Number(g.unit_margin) < 0 ? "text-red-300" : ""}`}>{money(g.unit_margin, BASE, locale)}</span><span className="text-base text-slate-200">{g.believed_margin !== null && g.believed_margin !== g.unit_margin ? t("earnsNot", { believed: money(g.believed_margin, BASE, locale) }) : t("earns", { pct: pct(g.margin_pct, locale, 0) })}</span></p>
                    ) : <p className="self-end text-base text-slate-200">{t("noPrice")}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {result ? (
        <>
          <label className="mt-8 flex items-center justify-between gap-4 text-base">{t("usual")}
            <input value={coefficient} inputMode="decimal" autoComplete="off" maxLength={6} placeholder="1,20" onChange={(e) => onCoefficient(e.target.value)} className="w-24 rounded-sm bg-white/10 px-3 py-2 text-right text-lg tabular-nums outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-white" />
          </label>
          {result.spread === "BY_VALUE" && result.goods.length > 1 ? <p className="mt-4 text-base text-slate-200">{t("byValue")}</p> : null}
          <div className="mt-8 flex flex-col gap-3">{children}</div>
        </>
      ) : null}
    </section>
  );
}
