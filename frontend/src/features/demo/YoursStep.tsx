"use client";

import { useState } from "react";
import { onDarkButton } from "@/features/marketing/styles";
import { site } from "@/lib/site";
import { count, eur, wholeNumber } from "./format";
import Step from "./Step";

const DEFAULT_PURCHASES = 1_000_000;
const grouped = (n: number) => (n ? count(n) : "");

/** From the made-up importer to the visitor: what a small gap weighs on their purchases. */
export default function YoursStep() {
  const [typed, setTyped] = useState(grouped(DEFAULT_PURCHASES));
  const [copied, setCopied] = useState(false);
  const purchases = wholeNumber(typed);
  const lost = eur(purchases * 0.05);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(site.contactEmail);
      setCopied(true);
    } catch {
      /* The address is the button's own text: it can still be read. */
    }
  }

  return (
    <Step
      title="Et chez vous ?"
      stage={
        <div className="bg-navy-900 p-6 text-white sm:p-10">
          {/* As large as the panel lets it be, whatever the amount. */}
          <p aria-live="polite" className="@container"><strong className="block font-display leading-none figure-proportional" style={{ fontSize: `min(6rem, ${150 / lost.length}cqw)` }}>{lost}</strong><span className="mt-4 block text-xl">chaque année, si 5&nbsp;% de frais vous échappent</span></p>
          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
            <a href={site.bookingUrl} className={onDarkButton}>Réserver 20 minutes</a>
            <button type="button" onClick={copyAddress} aria-live="polite" className="text-base text-slate-200 underline-offset-4 hover:underline">{copied ? "Adresse copiée" : <><span className="sr-only">Copier l&apos;adresse </span>{site.contactEmail}</>}</button>
          </div>
        </div>
      }
    >
      <div>
        <label htmlFor="demo-purchases" className="block">Vos achats importés par an, en euros</label>
        <input
          id="demo-purchases"
          inputMode="numeric"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value.slice(0, 15))}
          // Grouped once the typing is over: doing it on every key moved the caret and lost digits.
          onBlur={() => setTyped(grouped(purchases))}
          className="mt-2 w-full rounded-sm bg-slate-100 px-4 py-3 text-2xl font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>
    </Step>
  );
}
