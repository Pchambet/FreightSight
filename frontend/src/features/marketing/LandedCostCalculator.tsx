"use client";

import { useState } from "react";
import { eur, count, ratio, wholeNumber } from "@/features/demo/format";
import ContainerView, { NAVY, piecesPerTile } from "./ContainerView";
import { landedCost } from "./landedCost";
import { sectionTitle } from "./styles";

const FIELDS = [
  { key: "price", label: "Prix d'achat d'une pièce", unit: "€" },
  { key: "pieces", label: "Pièces dans le conteneur", unit: "" },
  { key: "freight", label: "Fret maritime", unit: "€" },
  { key: "otherFees", label: "Port, dédouanement, camion", unit: "€" },
  { key: "dutyPct", label: "Droits de douane", unit: "%" },
  { key: "coefficient", label: "Votre coefficient actuel", unit: "" },
] as const;
type Key = (typeof FIELDS)[number]["key"];
type Typed = Record<Key, string>;
export type Preset = { name: string; values: Typed };

const decimal = (typed: string) => (typed.trim() ? Number(typed.replace(/\s/g, "").replace(",", ".")) : NaN);
const whole = (typed: string) => (/\d/.test(typed) && !typed.includes("-") ? wholeNumber(typed) : NaN);

/** Null for what is not a usable figure: an empty field, a word, nothing in the box. */
const READ: Record<Key, (typed: string) => number | null> = {
  price: (t) => within(decimal(t), 0.01, 1_000_000),
  pieces: (t) => within(whole(t), 1, 1_000_000),
  freight: (t) => within(whole(t), 0, 1_000_000),
  otherFees: (t) => within(whole(t), 0, 1_000_000),
  dutyPct: (t) => within(decimal(t), 0, 100),
  coefficient: (t) => within(decimal(t), 0.1, 100),
};
function within(n: number, min: number, max: number) {
  return n >= min && n <= max ? n : null;
}

/** The home page's proof: the visitor's own article, in the box it travels in, at its real cost. */
export default function LandedCostCalculator({ presets }: { presets: Preset[] }) {
  const [typed, setTyped] = useState<Typed>(presets[0].values);
  const read = Object.fromEntries(FIELDS.map(({ key }) => [key, READ[key](typed[key])])) as Record<Key, number | null>;
  const known = Object.values(read).every((n) => n !== null) ? (read as Record<Key, number>) : null;
  const pieces = read.pieces ?? 0;
  const result = known && landedCost(known);
  const gap = known && result ? result.unit - known.price * known.coefficient : 0;
  const each = piecesPerTile(pieces);

  return (
    <div data-ui>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h2 className={sectionTitle}>Calculez-le sur un article</h2>
        <div role="group" aria-label="Exemples" className="flex gap-1.5">
          {presets.map((p) => (
            <button key={p.name} type="button" onClick={() => setTyped(p.values)} aria-pressed={p.values === typed} className="rounded-sm bg-blue-700 px-4 py-2.5 text-base font-medium text-white transition-colors hover:bg-blue-800 aria-pressed:bg-white aria-pressed:text-navy-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:gap-10">
        <div className="grid grid-cols-2 gap-x-3 self-start gap-y-4 rounded-sm bg-white p-4 text-slate-900 sm:p-6 lg:col-span-5">
          {FIELDS.map(({ key, label, unit }) => (
            <div key={key} className="flex flex-col justify-end">
              <label htmlFor={`cost-${key}`} className="text-sm leading-snug text-slate-700">{label}{unit ? ` (${unit})` : ""}</label>
              <input
                id={`cost-${key}`}
                inputMode={key === "pieces" ? "numeric" : "decimal"}
                autoComplete="off"
                value={typed[key]}
                onChange={(e) => setTyped({ ...typed, [key]: e.target.value.slice(0, 12) })}
                aria-invalid={read[key] === null}
                className="mt-1.5 w-full rounded-sm bg-slate-100 px-3 py-2.5 text-xl font-semibold outline-none transition-shadow hover:bg-slate-200/70 focus:ring-2 focus:ring-blue-600 aria-invalid:ring-2 aria-invalid:ring-red-600"
              />
            </div>
          ))}
        </div>

        <div className="min-w-0 lg:col-span-7">
          <ContainerView color={NAVY} pieces={Math.max(1, pieces)} label={`Conteneur de 40 pieds chargé de ${count(pieces)} pièces`} />
          <p className="mt-2 text-sm text-blue-50">Un conteneur de 40 pieds, {each === 1 ? "un carré par pièce" : `un carré pour ${count(each)} pièces`}.</p>
          <div aria-live="polite" className="mt-4">
            {known && result ? (
              <>
                <dl className="flex flex-wrap gap-x-12 gap-y-4">
                  <div>
                    <dt className="text-base text-blue-50">Vrai coefficient</dt>
                    <dd className="font-display text-6xl leading-none figure-proportional sm:text-7xl" data-testid="real-coefficient">{ratio(result.coefficient)}</dd>
                  </div>
                  <div>
                    <dt className="text-base text-blue-50">Prix de revient d&apos;une pièce</dt>
                    <dd className="font-display text-6xl leading-none figure-proportional sm:text-7xl">{eur(result.unit, 2)}</dd>
                  </div>
                </dl>
                <p className="mt-3 max-w-[52ch] text-lg leading-snug sm:text-xl">
                  {gap >= 0.005 ? <>Avec {ratio(known.coefficient)}, il vous manque {eur(gap, 2)} par pièce, soit {eur(gap * known.pieces)} sur ce conteneur.</>
                    : gap <= -0.005 ? <>Avec {ratio(known.coefficient)}, vous comptez {eur(-gap, 2)} de trop par pièce. Votre prix de vente est peut-être trop haut.</>
                    : <>Votre coefficient est juste pour cet article.</>}
                </p>
              </>
            ) : <p className="text-xl">Il manque une valeur pour calculer&nbsp;: le champ entouré de rouge.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
