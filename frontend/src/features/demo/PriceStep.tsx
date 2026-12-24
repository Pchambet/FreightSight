import Link from "next/link";
import { ChevronRight } from "lucide-react";
import Figure from "@/features/overview/Figure";
import PriceTable from "@/features/overview/PriceTable";
import { cents, type PriceRow } from "@/features/overview/rows";
import { frame } from "@/features/marketing/styles";
import { eur } from "./format";
import { arrived, board, gains } from "./story";

/** What a new price brings back over the units of the last arrival; the application's own figure for the one it advises. */
const regained = (now: PriceRow, before: PriceRow) =>
  now.price === before.price ? 0 : now.price === before.advised ? cents(before.toRecover) : Math.max(0, Math.round((cents(now.price) - cents(before.price)) * arrived[now.sku]));

/** The application's own screen: what the margins are missing, and the price that gives it back, one click away. */
export default function PriceStep({ rows, onPrice }: { rows: PriceRow[]; onPrice: (sku: string, price: string | null) => void }) {
  const missing = rows.reduce((sum, r) => sum + cents(r.toRecover), 0);
  const found = rows.reduce((sum, r) => sum + regained(r, board.find((b) => b.sku === r.sku)!), 0);
  const all = missing === 0;
  return (
    <div className={`${frame} space-y-5 py-6`}>
      <div className="grid gap-x-12 gap-y-4 bg-navy-900 p-6 text-white sm:px-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <h1 tabIndex={-1} className="outline-none" aria-live="polite">
          <span className={`block font-display text-[clamp(2.75rem,12vw,5rem)] leading-none figure-proportional ${all ? "text-emerald-400" : ""}`}><Figure cents={all ? found : missing} currency="EUR" locale="fr" /></span>
          <span className="mt-3 block text-xl font-normal">{all ? "de marge retrouvée, à ventes égales" : "de marge à retrouver sur les derniers arrivages"}</span>
          <span className={`mt-1 block text-lg font-normal text-emerald-400 ${all || !found ? "invisible" : ""}`}>{eur(found / 100)} déjà retrouvés</span>
        </h1>
        {/* On a phone the prices come first: the report says the two amounts itself. */}
        <ul className="-mx-3 text-lg lg:mx-0 lg:w-80 lg:self-center">
          {[`${eur(gains.duplicate)} facturés deux fois`, `${eur(gains.outlier)} de camion à vérifier`, "Voir le rapport"].map((line, i) => (
            <li key={line} className={i < 2 ? "max-lg:hidden" : ""}><Link href="/demo/audit" className="group flex items-center justify-between gap-6 rounded-sm px-3 py-2 hover:bg-white/10">{line}<ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden /></Link></li>
          ))}
        </ul>
      </div>
      <div className="border border-slate-200">
        <PriceTable rows={rows} currency="EUR" name={(r) => r.name} set={(r, price) => onPrice(r.sku, price)} apply={(r) => onPrice(r.sku, r.advised)} />
      </div>
    </div>
  );
}
