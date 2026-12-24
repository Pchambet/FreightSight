import Chair from "./Chair";
import { eur, ratio } from "./format";
import Step from "./Step";
import { chair, tour } from "./story";

/** The hook: a price everybody can picture, what one believes it earns, then what it does. */
export default function MarginStep({ shown }: { shown: boolean }) {
  const believed = chair.planned - chair.bought;
  const fees = (shown ? chair.landed : chair.planned) - chair.bought;
  const strip = [
    { label: "Achat", value: chair.bought, color: "bg-slate-300" },
    { label: "Frais", value: fees, color: "bg-navy-900" },
    { label: "Marge", value: chair.sale - chair.bought - fees, color: shown ? "bg-viz-rise" : "bg-emerald-500" },
  ];

  return (
    <Step
      title={<>Cette chaise se vend {eur(chair.sale)}. Combien <span className="whitespace-nowrap">gagnez-vous</span>&nbsp;?</>}
      stage={
        <div className="bg-slate-100 p-6 sm:p-10">
          <div className="flex items-end justify-between gap-4">
            <div aria-live="polite">
              <div className="text-lg text-slate-800">{shown ? "Vous gagnez" : "Vous pensez gagner"}</div>
              <div className="mt-1 font-display text-[clamp(2.75rem,14vw,6rem)] leading-none figure-proportional">{eur(shown ? chair.kept : chair.hoped, 2)}</div>
            </div>
            <Chair className="h-24 shrink-0 text-navy-900 max-[359px]:hidden sm:h-36" />
          </div>
          <div className="mt-8 flex h-20 sm:h-24" aria-hidden>
            {strip.map((s) => <div key={s.label} className={`${s.color} transition-[width,background-color] duration-700 ease-out`} style={{ width: `${(s.value / chair.sale) * 100}%` }} />)}
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-x-4">
            {strip.map((s) => (
              <div key={s.label}>
                <dt className="flex items-center gap-2 text-base text-slate-700"><span className={`h-2.5 w-2.5 shrink-0 ${s.color}`} aria-hidden />{s.label}</dt>
                <dd className="text-xl font-semibold sm:text-2xl">{eur(s.value, 2)}</dd>
              </div>
            ))}
          </dl>
        </div>
      }
    >
      {shown
        ? <p>Le bateau, la douane et le camion ont coûté {eur(fees, 2)}, pas {eur(believed, 2)}.</p>
        : <p>Vous l&apos;achetez {eur(chair.bought, 2)}. Pour le bateau, la douane et le camion, vous multipliez par {ratio(tour.assumed_coefficient)}.</p>}
    </Step>
  );
}
