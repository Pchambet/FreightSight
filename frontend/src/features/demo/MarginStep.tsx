"use client";

import { useState } from "react";
import Chair from "./Chair";
import { eur, percent, ratio } from "./format";
import { primaryButton } from "@/features/marketing/styles";
import Step from "./Step";
import type { Tour } from "./story";

/** The hook: a price everybody can picture, a margin the visitor commits to, then the real one. */
export default function MarginStep({ tour, shown, onShow }: { tour: Tour; shown: boolean; onShow: (shown: boolean) => void }) {
  const price = Number(tour.chair.sale_price);
  const bought = Number(tour.chair.unit_fob);
  const landed = Number(tour.chair.unit_landed);
  const planned = bought * Number(tour.assumed_coefficient);
  const believed = ((price - planned) / price) * 100;

  // Null until the slider moves: the page never puts words in the mouth of someone who said nothing.
  const [guess, setGuess] = useState<number | null>(null);
  const answer = guess ?? Math.round(believed);
  const cost = shown ? landed : planned;
  const strip = [
    { label: "Prix d'achat", value: bought, color: "bg-slate-300" },
    { label: shown ? "Frais réels" : "Frais prévus", value: cost - bought, color: "bg-blue-600" },
    { label: shown ? "Marge restante" : "Marge espérée", value: price - cost, color: "bg-emerald-500" },
  ];

  return (
    <Step
      title={<>Cette chaise se vend {eur(price)}. Combien <span className="whitespace-nowrap">gagnez-vous</span> dessus&nbsp;?</>}
      stage={
        <div className="rounded-2xl bg-slate-100 p-5 sm:p-8">
          <div className="flex items-end justify-between gap-4">
            <div aria-live="polite">
              <div className="text-sm text-slate-600">{shown ? "Marge réelle, toutes factures reçues" : "Marge selon votre coefficient"}</div>
              <div className={`mt-1 text-5xl font-semibold tracking-tight figure-proportional min-[380px]:text-6xl sm:text-7xl ${shown ? "text-red-700" : "text-slate-900"}`}>
                {percent(shown ? tour.chair.margin_real_pct : believed)}
              </div>
              <div className="mt-2 text-base text-slate-600">
                {shown ? <>La chaise revient à <strong className="font-semibold text-slate-900">{eur(landed, 2)}</strong>, pas à {eur(planned, 2)}.</> : <>La chaise vous reviendrait à {eur(planned, 2)}.</>}
              </div>
            </div>
            <Chair className="h-24 shrink-0 sm:h-36" />
          </div>

          <div className="mt-6 flex h-20 gap-0.5 overflow-hidden rounded-lg sm:h-24" aria-hidden>
            {strip.map((s) => (
              <div key={s.color} className={`${s.color} transition-[width] duration-700 ease-out`} style={{ width: `${(s.value / price) * 100}%` }} />
            ))}
          </div>
          <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-3">
            {strip.map((s) => (
              <div key={s.color} className="flex items-baseline justify-between gap-3 sm:block">
                <dt className="flex items-center gap-2 text-sm text-slate-600"><span className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${s.color}`} aria-hidden />{s.label}</dt>
                <dd className="text-xl font-semibold text-slate-900 sm:mt-0.5">{eur(s.value, 2)}</dd>
              </div>
            ))}
          </dl>
        </div>
      }
    >
      <p>
        Vous dirigez une société qui importe du mobilier de jardin. La chaise est achetée {eur(bought, 2)} en Chine. Pour couvrir le bateau, la douane et le camion, vous multipliez par {ratio(tour.assumed_coefficient)}, comme toujours.
      </p>
      {shown ? (
        <>
          <p className="text-slate-900">
            {guess !== null && guess > Number(tour.chair.margin_real_pct) + 1 ? <>Vous aviez dit {guess}&nbsp;%. </> : null}
            Près de la moitié de la marge prévue n&apos;existe pas, et rien ne le montrait au moment de fixer le prix.
          </p>
          <button type="button" onClick={() => onShow(false)} className="text-base font-medium text-blue-700 underline underline-offset-4 hover:no-underline">Revoir la marge prévue</button>
        </>
      ) : (
        <div className="rounded-xl border border-slate-200 p-4">
          <label htmlFor="demo-guess" className="flex items-baseline justify-between gap-3 text-base text-slate-900">
            <span>À votre avis, la vraie marge&nbsp;?</span>
            <output htmlFor="demo-guess" className="text-xl font-semibold">{answer}&nbsp;%</output>
          </label>
          <input id="demo-guess" type="range" min={0} max={60} value={answer} onChange={(e) => setGuess(Number(e.target.value))} className="mt-3 w-full accent-blue-600" />
          <button type="button" onClick={() => onShow(true)} className={`${primaryButton} mt-4 w-full sm:w-auto`}>Voir la vraie marge</button>
        </div>
      )}
    </Step>
  );
}
