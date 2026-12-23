"use client";

import { useState } from "react";
import { site } from "@/lib/site";
import { count, eur } from "./format";
import Step, { primaryButton, quietButton } from "./Step";

const DEFAULT_PURCHASES = 1_000_000;

/** An amount as people type or paste it: "1 000 000", "1.000.000", "1000000,50" (the cents are dropped). */
const amount = (typed: string) => Number(typed.replace(/[.,]\d{1,2}$/, "").replace(/\D/g, ""));
const grouped = (n: number) => (n ? count(n) : "");

/** From the made-up importer to the visitor: what a small gap weighs on their purchases, and one next step. */
export default function YoursStep() {
  const [typed, setTyped] = useState(grouped(DEFAULT_PURCHASES));
  const [copied, setCopied] = useState(false);
  const purchases = amount(typed);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(site.contactEmail);
      setCopied(true);
    } catch {
      /* The address is written next to the button: it can still be selected by hand. */
    }
  }

  return (
    <Step
      title="Et sur vos conteneurs à vous ?"
      stage={
        <div className="rounded-2xl bg-navy-900 p-6 text-white sm:p-10">
          <h2 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">Envoyez une facture de transitaire et la commande qui va avec.</h2>
          <p className="mt-3 text-lg leading-relaxed text-slate-300">Vous recevez le coût réel de chaque article avant la fin du jour ouvré suivant. C&apos;est gratuit, et vos fichiers sont supprimés sept jours après.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={site.quickCheckUrl} className={primaryButton}>Envoyer une facture</a>
            <a href={site.bookingUrl} className={quietButton}>Réserver 20 minutes</a>
          </div>
          <p className="mt-6 text-sm text-slate-300">
            Ou écrivez à <span className="select-all font-medium text-white">{site.contactEmail}</span>{" "}
            <button type="button" onClick={copyAddress} className="ml-1 underline underline-offset-4 hover:no-underline">{copied ? "Adresse copiée" : "Copier l'adresse"}</button>
          </p>
        </div>
      }
    >
      <p>Votre coefficient est peut-être juste. La seule façon de le savoir, c&apos;est de le comparer à vos factures.</p>
      <div className="rounded-xl border border-slate-200 p-4">
        <label htmlFor="demo-purchases" className="block text-base text-slate-900">Vos achats importés, par an</label>
        <div className="mt-2 flex items-center gap-2">
          <input
            id="demo-purchases"
            inputMode="numeric"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value.slice(0, 15))}
            // Grouped once the typing is over: doing it on every key moved the caret and lost digits.
            onBlur={() => setTyped(grouped(purchases))}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-xl font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-600"
          />
          <span className="text-xl font-semibold text-slate-900">€</span>
        </div>
        <p className="mt-3 text-base text-slate-600" aria-live="polite">
          Un écart de 0,05 sur le coefficient, ce sont <strong className="font-semibold text-slate-900">{eur(purchases * 0.05)}</strong> de frais par an que vos prix ne prévoient pas.
        </p>
      </div>
    </Step>
  );
}
