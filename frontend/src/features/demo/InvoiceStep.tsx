import { Ban, Check } from "lucide-react";
import { eur } from "./format";
import { primaryButton, quietButton } from "@/features/marketing/styles";
import Step from "./Step";
import type { Tour } from "./story";

/** What has been done with the invoice so far, in order. */
export const PHASES = ["received", "read", "accepted", "copy"] as const;
export type Phase = (typeof PHASES)[number];

/** Where the figures come from: the forwarder's own invoice, read line by line, accepted by a person. */
export default function InvoiceStep({ tour, costTypes, phase, onPhase }: { tour: Tour; costTypes: Record<string, string>; phase: Phase; onPhase: (phase: Phase) => void }) {
  const { invoice, copy } = tour;
  const read = phase !== "received";
  const [parasol] = invoice.units;

  return (
    <Step
      title="Tout vient de la facture de votre transitaire."
      stage={
        <div className="rounded-2xl bg-slate-100 p-4 sm:p-6">
          <div className="rounded-sm bg-white p-5 shadow-pop sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-4">
              <div>
                <div className="font-semibold text-slate-900">{invoice.vendor}</div>
                <div className="text-sm text-slate-500">Commissionnaire de transport</div>
              </div>
              <div className="text-sm text-slate-600 sm:text-right">
                <div>Facture {invoice.number}</div>
                <div>Conteneur {invoice.container_number}</div>
              </div>
            </div>
            <ul className="divide-y divide-slate-100">
              {invoice.lines.map((line, i) => (
                <li key={line.cost_type} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                    <span className={`rounded-sm py-0.5 transition-colors duration-300 ${read ? "bg-blue-100 text-blue-950" : "text-slate-700"}`} style={{ transitionDelay: `${i * 140}ms` }}>{line.description}</span>
                    <span className={`text-slate-500 transition-opacity duration-300 ${read ? "opacity-100" : "opacity-0"}`} style={{ transitionDelay: `${i * 140 + 80}ms` }} aria-hidden={!read}>{costTypes[line.cost_type]}</span>
                  </span>
                  <span className="w-20 shrink-0 text-right font-medium text-slate-900">{eur(line.amount, 2)}</span>
                  <Check className={`h-4 w-4 shrink-0 text-emerald-600 transition-opacity ${phase === "accepted" || phase === "copy" ? "opacity-100" : "opacity-0"}`} aria-hidden />
                </li>
              ))}
            </ul>
            <div className="flex justify-between border-t border-slate-300 pt-3 text-sm font-semibold"><span>Total HT</span><span className="pr-7">{eur(invoice.total, 2)}</span></div>
          </div>
        </div>
      }
    >
      <p>Vous déposez le PDF reçu par mail. L&apos;application lit chaque ligne, reconnaît le type de frais et le conteneur. Aucune ressaisie, aucun changement de logiciel.</p>
      <div className="space-y-4 lg:min-h-44">
        <div aria-live="polite" className="text-slate-900">
          {phase === "read" ? <p>Cinq lignes lues, et leur somme est bien le total de la facture. Rien ne compte tant que vous n&apos;avez pas accepté.</p> : null}
          {phase === "accepted" ? <p>Le parasol acheté {eur(parasol.unit_fob, 2)} revient à <strong className="text-2xl font-semibold">{eur(parasol.unit_landed, 2)}</strong>, livré à l&apos;entrepôt.</p> : null}
          {phase === "copy" ? (
            <div className="flex gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-base text-red-900">
              <Ban className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <p><strong className="font-semibold">Facture {copy.number} refusée&nbsp;: elle figure déjà dans vos coûts.</strong> {eur(copy.total, 2)} qui ne seront pas comptés deux fois.</p>
            </div>
          ) : null}
        </div>
        {phase === "received" ? <button type="button" className={primaryButton} onClick={() => onPhase("read")}>Lire la facture</button> : null}
        {phase === "read" ? <button type="button" className={primaryButton} onClick={() => onPhase("accepted")}>Accepter les cinq lignes</button> : null}
        {phase === "accepted" ? <button type="button" className={quietButton} onClick={() => onPhase("copy")}>Déposer une facture déjà payée</button> : null}
        {phase === "copy" ? <button type="button" className="text-base font-medium text-blue-700 underline underline-offset-4 hover:no-underline" onClick={() => onPhase("received")}>Recommencer</button> : null}
      </div>
      <p className="text-sm text-slate-500">Cette page rejoue la lecture d&apos;un PDF par l&apos;application, qui prend quelques secondes. Les factures scannées ne sont pas encore lues.</p>
    </Step>
  );
}
