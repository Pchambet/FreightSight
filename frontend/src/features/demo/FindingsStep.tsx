import Link from "next/link";
import { eur } from "./format";
import { primaryButton } from "@/features/marketing/styles";
import Step from "./Step";
import type { Tour } from "./story";

/** What the quarter's invoices hide, each as a question to put to someone, never as a promised saving. */
export default function FindingsStep({ tour }: { tour: Tour }) {
  const twice = tour.findings.find((f) => f.code === "DUPLICATE_CHARGE")!;
  const odd = tour.findings.find((f) => f.code === "OUTLIER_CHARGE")!;
  const late = tour.demurrage;
  const items = [
    { amount: twice.amount, box: twice.container_number, what: "Manutention du port facturée deux fois", why: "Même montant, même conteneur, sur deux factures du même transitaire.", ask: "Établi, à faire justifier" },
    { amount: odd.amount, box: odd.container_number, what: "Un camion bien plus cher que les autres", why: `${eur(odd.params.amount!)} pour un trajet facturé ${eur(odd.params.median!)} en général.`, ask: "À vérifier avec le transporteur" },
    { amount: late.paid, box: late.container_number, what: `Un conteneur sorti du port ${late.days_over} jours trop tard`, why: "La pénalité est arrivée avec la facture, trop tard pour l'éviter.", ask: "Payé" },
  ];
  return (
    <Step
      title="En les relisant toutes, il trouve ce qui cloche."
      stage={
        <ul className="divide-y divide-slate-200 rounded-2xl bg-slate-100 px-5 sm:px-8">
          {items.map((item) => (
            <li key={item.box} className="grid gap-x-6 gap-y-1 py-6 sm:grid-cols-[7rem_1fr]">
              <div className="text-3xl font-semibold tracking-tight text-slate-900 figure-proportional">{eur(item.amount)}</div>
              <div>
                <div className="text-lg font-semibold text-slate-900">{item.what}</div>
                <p className="mt-1 text-slate-600">{item.why}</p>
                <p className="mt-1 text-sm text-slate-500">{item.ask}. Conteneur {item.box}.</p>
              </div>
            </li>
          ))}
        </ul>
      }
    >
      <p>Une facture seule a toujours l&apos;air normale. C&apos;est en comparant celles d&apos;un trimestre que les erreurs sortent.</p>
      <p>Tout tient dans un document à poser devant votre comptable ou votre transitaire&nbsp;: les marges réelles, les anomalies et la preuve de chaque chiffre.</p>
      <Link href="/demo/audit" className={primaryButton}>Ouvrir l&apos;audit du trimestre</Link>
    </Step>
  );
}
