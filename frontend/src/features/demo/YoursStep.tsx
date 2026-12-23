"use client";

import { useState } from "react";
import { onDarkButton, primaryButton } from "@/features/marketing/styles";
import { site } from "@/lib/site";
import { count, eur, wholeNumber } from "./format";
import Step from "./Step";

const DEFAULT_PURCHASES = 1_000_000;
const grouped = (n: number) => (n ? count(n) : "");

/** From the made-up importer to the visitor: what a small gap weighs on their purchases, and one next step. */
export default function YoursStep() {
  const [typed, setTyped] = useState(grouped(DEFAULT_PURCHASES));
  const [copied, setCopied] = useState(false);
  const purchases = wholeNumber(typed);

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
          <h2 className="font-display text-3xl leading-[1.08] text-balance sm:text-4xl">Envoyez-moi une facture et sa commande</h2>
          <p className="mt-4 text-lg leading-relaxed text-slate-200">Vous recevez le vrai coût de chaque article avant la fin du jour ouvré suivant. C&apos;est gratuit.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href={site.quickCheckUrl} className={onDarkButton}>Envoyer une facture</a>
            <a href={site.bookingUrl} className={`${primaryButton} focus-visible:outline-white`}>Réserver 20 minutes</a>
          </div>
          <button type="button" onClick={copyAddress} aria-live="polite" className="mt-6 text-base text-slate-200 underline-offset-4 hover:underline">{copied ? "Adresse copiée" : <><span className="sr-only">Copier l&apos;adresse </span>{site.contactEmail}</>}</button>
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
      <p aria-live="polite">5&nbsp;% de frais oubliés, chaque année&nbsp;: <strong className="mt-2 block font-display text-6xl leading-none text-slate-900 figure-proportional">{eur(purchases * 0.05)}</strong></p>
    </Step>
  );
}
