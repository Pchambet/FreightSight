"use client";

import { useState } from "react";
import { FAMILY_BG, foldFamilies, COST_FAMILIES, type CostFamily } from "@/components/charts/families";
import { count, eur, ratio } from "./format";
import Step from "./Step";
import type { Tour } from "./story";

const MIN = 1;
const MAX = 1.4;
const NAMES: Record<CostFamily, string> = { freight: "Fret", port: "Port", customs: "Douane", delivery: "Camion", dnd: "Retards au port", other: "Autres" };

/** The same mistake over a quarter, with the visitor's own coefficient in hand. */
export default function CoefficientStep({ tour }: { tour: Tour }) {
  const { quarter } = tour;
  const [coefficient, setCoefficient] = useState(Number(tour.assumed_coefficient));
  const fob = Number(quarter.fob);
  const spent = Number(quarter.landed) - fob;
  const planned = fob * (coefficient - 1);
  const missing = spent - planned;
  const families = foldFamilies(quarter.fees_by_type);
  const scale = fob * (MAX - 1);
  const width = (n: number) => `${(n / scale) * 100}%`;

  return (
    <Step
      title="Sur trois mois, l'oubli se compte en milliers d'euros."
      stage={
        <div className="rounded-2xl bg-slate-100 p-5 sm:p-8">
          <div className="text-sm text-slate-600">{missing > 0 ? "Frais que vos prix n'ont pas prévus" : "Frais prévus en trop dans vos prix"}</div>
          <div className={`mt-1 text-5xl font-semibold tracking-tight figure-proportional sm:text-7xl ${missing > 0 ? "text-red-700" : "text-slate-900"}`}>{eur(Math.abs(missing))}</div>

          <div className="mt-8 space-y-4">
            <div>
              <div className="mb-1.5 flex justify-between gap-3 text-sm"><span className="text-slate-600">Ce que votre coefficient prévoit</span><span className="font-semibold">{eur(planned)}</span></div>
              <div className="flex h-9">
                <div className="rounded-l bg-navy-900" style={{ width: width(planned) }} />
                {missing > 0 ? <div className="rounded-r border-2 border-dashed border-red-600 bg-red-50" style={{ width: width(missing) }} /> : null}
              </div>
            </div>
            <div>
              <div className="mb-1.5 flex justify-between gap-3 text-sm"><span className="text-slate-600">Ce que le trimestre a coûté</span><span className="font-semibold">{eur(spent)}</span></div>
              <div className="flex h-9 gap-0.5 overflow-hidden rounded" style={{ width: width(spent) }} aria-hidden>
                {COST_FAMILIES.filter((f) => families[f] > 0).map((f) => <div key={f} className={FAMILY_BG[f]} style={{ width: `${(families[f] / spent) * 100}%`, minWidth: 3 }} />)}
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                {COST_FAMILIES.filter((f) => families[f] > 0).map((f) => (
                  <li key={f} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-[3px] ${FAMILY_BG[f]}`} aria-hidden />{NAMES[f]} {eur(families[f])}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      }
    >
      <p>{count(quarter.containers)} conteneurs, {eur(quarter.fob)} d&apos;achats. Le vrai coefficient du trimestre était {ratio(quarter.coefficient)}.</p>
      <div className="rounded-xl border border-slate-200 p-4">
        <label htmlFor="demo-coefficient" className="flex items-baseline justify-between gap-3 text-base text-slate-900">
          <span>Et avec votre coefficient&nbsp;?</span>
          <output htmlFor="demo-coefficient" className="text-xl font-semibold">× {ratio(coefficient)}</output>
        </label>
        <input id="demo-coefficient" type="range" min={MIN} max={MAX} step={0.01} value={coefficient} onChange={(e) => setCoefficient(Number(e.target.value))} className="mt-3 w-full accent-blue-600" />
      </div>
      <p className="text-slate-900">{missing > 0 ? "Cet argent est sorti. Il manque simplement dans le calcul qui a servi à fixer les prix." : "Trop haut, le coefficient protège la marge, mais il gonfle les prix des articles qui voyagent bien."}</p>
    </Step>
  );
}
