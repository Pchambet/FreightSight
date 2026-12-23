import { Check } from "lucide-react";
import { primaryButton, textLink } from "@/features/marketing/styles";
import { eur } from "./format";
import Step from "./Step";
import { tour } from "./story";

const { invoice } = tour;
const [parasol] = invoice.units;

/** The forwarder's invoice as it arrives. Its wording is the PDF's own, in capitals as such invoices print it. */
export function InvoicePaper({ read = false }: { read?: boolean }) {
  return (
    <div data-ui className="bg-white p-5 sm:p-7">
      <div className="text-lg font-semibold">{invoice.vendor}</div>
      <ul className="mt-5 space-y-3">
        {invoice.lines.map((line, i) => (
          <li key={line.cost_type} className="flex items-baseline justify-between gap-4">
            <span className={`px-1 text-sm uppercase leading-6 transition-colors duration-300 ${read ? "bg-blue-100" : ""}`} style={{ transitionDelay: `${i * 140}ms` }}>{line.description}</span>
            <span className="flex shrink-0 items-center gap-2">
              {eur(line.amount, 2)}
              {read ? <Check className="h-4 w-4 text-emerald-700" aria-hidden /> : null}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex justify-between gap-4 px-1 text-lg font-semibold"><span>Total</span><span>{eur(invoice.total, 2)}</span></div>
    </div>
  );
}

/** Where the figures come from: the forwarder's own invoice, read line by line. */
export default function InvoiceStep({ read, onRead }: { read: boolean; onRead: (read: boolean) => void }) {
  return (
    <Step title="Tout est dans la facture de votre transitaire." stage={<div className="bg-slate-100 p-4 sm:p-8"><InvoicePaper read={read} /></div>}>
      <div aria-live="polite">
        {read
          ? <p>Le parasol acheté {eur(parasol.unit_fob, 2)} revient à <strong className="mt-2 block font-display text-6xl leading-none text-slate-900 figure-proportional">{eur(parasol.unit_landed, 2)}</strong></p>
          : <p>Déposez le PDF. Chaque ligne est lue, puis répartie sur vos articles.</p>}
      </div>
      {read
        ? <button type="button" className={textLink} onClick={() => onRead(false)}>Recommencer</button>
        : <button type="button" className={primaryButton} onClick={() => onRead(true)}>Lire la facture</button>}
    </Step>
  );
}
