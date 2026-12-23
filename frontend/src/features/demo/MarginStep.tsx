import { primaryButton, textLink } from "@/features/marketing/styles";
import Chair from "./Chair";
import { eur, percent, ratio } from "./format";
import Step from "./Step";
import { chair, tour } from "./story";

/** The hook: a price everybody can picture, the margin one believes in, then the real one. */
export default function MarginStep({ shown, onShow }: { shown: boolean; onShow: (shown: boolean) => void }) {
  const cost = shown ? chair.landed : chair.planned;
  const strip = [
    { label: "Achat", value: chair.bought, color: "bg-slate-300" },
    { label: "Frais", value: cost - chair.bought, color: "bg-navy-900" },
    { label: "Marge", value: chair.sale - cost, color: shown ? "bg-viz-rise" : "bg-emerald-500" },
  ];

  return (
    <Step
      title={<>Cette chaise se vend {eur(chair.sale)}. Combien <span className="whitespace-nowrap">gagnez-vous</span> dessus&nbsp;?</>}
      stage={
        <div className="bg-slate-100 p-6 sm:p-10">
          <div className="flex items-end justify-between gap-4">
            <div aria-live="polite">
              <div className="text-lg text-slate-800">{shown ? "Marge réelle" : "Marge prévue"}</div>
              <div className="mt-1 font-display text-[clamp(3.25rem,16vw,6rem)] leading-none figure-proportional">{percent(shown ? tour.chair.margin_real_pct : (chair.hoped / chair.sale) * 100)}</div>
            </div>
            <Chair className="h-24 shrink-0 text-navy-900 sm:h-36" />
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
      {shown ? (
        <>
          <p>Près de la moitié de la marge prévue n&apos;existe pas.</p>
          <button type="button" onClick={() => onShow(false)} className={textLink}>Revoir la marge prévue</button>
        </>
      ) : (
        <>
          <p>Vous l&apos;achetez {eur(chair.bought, 2)}. Pour le bateau, la douane et le camion, vous multipliez par {ratio(tour.assumed_coefficient)}.</p>
          <button type="button" onClick={() => onShow(true)} className={primaryButton}>Voir la vraie marge</button>
        </>
      )}
    </Step>
  );
}
