import { eur } from "./format";
import { gains } from "./story";

/** The quarter in three amounts, on the home page and in the demo. */
export default function Gains() {
  return (
    <dl className="space-y-8 sm:space-y-10">
      {[
        [gains.forgotten, "de frais oubliés par le coefficient"],
        [gains.outlier, "de camion au-dessus du prix habituel"],
        [gains.duplicate, "facturés deux fois"],
      ].map(([amount, what]) => (
        <div key={what} className="flex flex-col-reverse">
          <dt className="mt-1 text-xl text-slate-800">{what}</dt>
          <dd className="font-display text-6xl leading-none figure-proportional sm:text-7xl">{eur(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}
