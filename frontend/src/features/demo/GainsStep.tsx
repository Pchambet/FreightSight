import Link from "next/link";
import { primaryButton } from "@/features/marketing/styles";
import Gains from "./Gains";
import Step from "./Step";
import { gains } from "./story";

/** What a quarter of invoices gives back once they are read together. */
export default function GainsStep() {
  return (
    <Step title="Sur trois mois, voilà ce qu'on retrouve." stage={<div className="bg-slate-100 p-6 sm:p-10"><Gains /></div>}>
      <p>{gains.containers} conteneurs, toutes les factures comparées entre elles.</p>
      <Link href="/demo/audit" className={primaryButton}>Voir le rapport</Link>
    </Step>
  );
}
