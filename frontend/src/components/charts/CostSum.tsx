import { ChevronRight } from "lucide-react";

export type Fee = {
  key: string;
  name: React.ReactNode;
  amount: React.ReactNode;
  /** Drawn against the heaviest fee. Null: no bar. */
  weight: number | null;
  /** The invoices behind it, behind a click. */
  detail?: React.ReactNode;
};
type Line = { name: string; amount: React.ReactNode };

const grid = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 px-5 py-3.5 text-base md:grid-cols-[minmax(0,1fr)_30%_9rem]";

/** From what was paid to the supplier to what the goods really cost, laid out like the sum it is. */
export default function CostSum({ label, bought, fees, totals, children }: { label: string; bought: Line; fees: Fee[]; totals: Line[]; children?: React.ReactNode }) {
  const most = Math.max(...fees.map((f) => f.weight ?? 0), 0);
  const line = (l: Line, strong: boolean) => (
    <div key={l.name} className={`${grid} ${strong ? "font-semibold text-slate-900" : "text-slate-700"}`}>
      <span>{l.name}</span><span className="max-md:hidden" /><span className="text-right tabular-nums">{l.amount}</span>
    </div>
  );
  return (
    <section aria-label={label} className="overflow-hidden rounded-xl border border-slate-200 bg-white print:break-inside-avoid">
      {line(bought, false)}
      <ul className="divide-y divide-slate-100 border-y border-slate-200">
        {fees.map((f) => {
          const row = (
            <>
              <span className="flex min-w-0 items-center gap-2 font-medium text-slate-900">
                {f.name}
                {f.detail ? <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open/fee:rotate-90 print:hidden" aria-hidden /> : null}
              </span>
              <span className="max-md:hidden" aria-hidden>{f.weight && most > 0 ? <span className="block h-2 min-w-1 rounded-r bg-blue-600" style={{ width: `${(f.weight / most) * 100}%` }} /> : null}</span>
              <span className="whitespace-nowrap text-right tabular-nums">{f.amount}</span>
            </>
          );
          return (
            <li key={f.key}>
              {f.detail ? (
                <details className="group/fee">
                  <summary className={`${grid} cursor-pointer list-none hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 [&::-webkit-details-marker]:hidden`}>{row}</summary>
                  {f.detail}
                </details>
              ) : <div className={grid}>{row}</div>}
            </li>
          );
        })}
      </ul>
      {totals.map((l) => line(l, true))}
      {children}
    </section>
  );
}
