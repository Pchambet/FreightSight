export type Weight = {
  key: string;
  name: React.ReactNode;
  /** What the bar draws, against the heaviest row. Null: unknown, no bar. */
  share: number | null;
  /** The row's figures, the one that concludes last: a phone shows only that one. */
  cells: React.ReactNode[];
};

/**
 * What weighs, one row each: the figure, and the same figure as a length. One colour on purpose: a
 * length is read at a glance, a palette has to be learnt first.
 */
export default function Weights({ head, rows }: { head: string[]; rows: Weight[] }) {
  const most = Math.max(...rows.map((r) => r.share ?? 0), 0);
  const last = head.length - 2;
  return (
    <table className="w-full text-base">
      <thead className="border-b border-slate-200 text-sm text-slate-600">
        <tr>
          <th scope="col" className="py-3 pl-5 pr-3 text-left font-medium">{head[0]}</th>
          <td className="max-md:hidden" aria-hidden />
          {head.slice(1).map((h, i) => <th key={h} scope="col" className={`px-3 py-3 text-right font-medium last:pr-5 ${i < last ? "max-sm:hidden" : ""}`}>{h}</th>)}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r) => (
          <tr key={r.key} className="h-13 hover:bg-slate-50">
            <th scope="row" className="py-2 pl-5 pr-3 text-left font-medium text-slate-900">{r.name}</th>
            <td className="w-[30%] px-3 max-md:hidden" aria-hidden>
              {r.share && most > 0 ? <span className="block h-2 min-w-1 rounded-r bg-blue-600" style={{ width: `${(r.share / most) * 100}%` }} /> : null}
            </td>
            {r.cells.map((cell, i) => <td key={i} className={`whitespace-nowrap px-3 text-right tabular-nums last:pr-5 ${i < last ? "text-slate-600 max-sm:hidden" : "font-semibold text-slate-900"}`}>{cell}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
