"use client";

import { useState } from "react";
import { count, eur, ratio, wholeNumber } from "@/features/demo/format";
import ContainerView, { NAVY } from "./ContainerView";
import { sectionTitle } from "./styles";

const FIELDS = [
  { key: "price", label: "Prix d'achat (€)" },
  { key: "pieces", label: "Pièces par conteneur" },
  { key: "fees", label: "Frais du conteneur (€)" },
  { key: "coefficient", label: "Votre coefficient" },
] as const;
type Key = (typeof FIELDS)[number]["key"];
type Typed = Record<Key, string>;

const decimal = (typed: string) => (typed.trim() ? Number(typed.replace(/\s/g, "").replace(",", ".")) : NaN);
const whole = (typed: string) => (/\d/.test(typed) && !typed.includes("-") ? wholeNumber(typed) : NaN);
const within = (n: number, min: number, max: number) => (n >= min && n <= max ? n : null);

/** Null for what is not a usable figure: an empty field, a word, nothing in the box. */
const READ: Record<Key, (typed: string) => number | null> = {
  price: (t) => within(decimal(t), 0.01, 1_000_000),
  pieces: (t) => within(whole(t), 1, 1_000_000),
  fees: (t) => within(whole(t), 0, 10_000_000),
  coefficient: (t) => within(decimal(t), 0.1, 100),
};

/** The visitor's own article, alone in the box it travels in: what the usual coefficient forgets. */
export default function LandedCostCalculator({ example }: { example: Typed }) {
  const [typed, setTyped] = useState(example);
  const read = Object.fromEntries(FIELDS.map(({ key }) => [key, READ[key](typed[key])])) as Record<Key, number | null>;
  const known = Object.values(read).every((n) => n !== null) ? (read as Record<Key, number>) : null;
  const goods = known ? known.price * known.pieces : 0;
  const missing = known ? goods + known.fees - goods * known.coefficient : 0;

  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <h2 className={sectionTitle}>Et sur vos articles&nbsp;?</h2>
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 lg:mt-8">
          {FIELDS.map(({ key, label }) => (
            <div key={key} className="flex flex-col justify-end">
              <label htmlFor={`cost-${key}`} className="text-base leading-snug">{label}</label>
              <input
                id={`cost-${key}`}
                inputMode={key === "pieces" ? "numeric" : "decimal"}
                autoComplete="off"
                value={typed[key]}
                onChange={(e) => setTyped({ ...typed, [key]: e.target.value.slice(0, 12) })}
                aria-invalid={read[key] === null}
                className="mt-2 w-full rounded-sm bg-slate-100 px-4 py-3 text-2xl font-semibold outline-none transition-shadow hover:bg-slate-200/70 focus:ring-2 focus:ring-blue-600 aria-invalid:ring-2 aria-invalid:ring-red-600"
              />
            </div>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col justify-between gap-6 lg:col-span-7">
        <ContainerView pieces={Math.max(1, read.pieces ?? 1)} color={NAVY} label={`Conteneur de 40 pieds chargé de ${count(read.pieces ?? 0)} pièces`} />
        <div aria-live="polite" data-testid="calculation">
          {known ? (
            <>
              <p className="font-display text-[clamp(3.5rem,14vw,6rem)] leading-none figure-proportional">{eur(Math.abs(missing))}</p>
              <p className="mt-3 text-xl">{missing >= 0 ? "oubliés" : "comptés en trop"} sur ce conteneur. Vrai coefficient&nbsp;: <strong className="font-semibold">{ratio(1 + known.fees / goods)}</strong></p>
            </>
          ) : <p className="text-xl">Complétez le champ en rouge.</p>}
        </div>
      </div>
    </div>
  );
}
