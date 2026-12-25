import Chair from "@/features/demo/Chair";
import { eur } from "@/features/demo/format";
import { chair } from "@/features/demo/story";

/** What a price is made of, to the scale of the dearest of the two. */
function PriceBar({ sale, margin, tones, className }: { sale: number; margin: number; tones: string[]; className: string }) {
  const parts = [["Achat", chair.bought], ["Frais", sale - margin - chair.bought], ["Marge", margin]] as const;
  return (
    <div className={`mt-5 flex h-14 text-sm font-medium sm:mt-8 sm:h-24 sm:text-base ${className}`} style={{ width: `${(sale / chair.fairPrice) * 100}%` }} aria-hidden>
      {parts.map(([name, value], i) => <div key={name} className={`flex items-end p-1.5 sm:p-2 ${tones[i]}`} style={{ width: `${(value / sale) * 100}%` }}>{name}</div>)}
    </div>
  );
}

/** The gain, at first sight: one chair, priced on the usual coefficient, then on what it really cost. */
export default function BeforeAfter() {
  return (
    <section aria-label="Avant et après" className="grid lg:grid-cols-2">
      {[
        { name: "Avant", margin: chair.kept, sale: chair.sale, knew: <>Vous pensiez qu&apos;elle coûtait {eur(chair.planned, 2)}.</>, ground: "bg-slate-200 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))]", tones: ["bg-white", "bg-navy-900 text-white", "bg-viz-rise text-navy-950"], bar: "" },
        { name: "Après", margin: chair.hoped, sale: chair.fairPrice, knew: <>Vous savez qu&apos;elle coûte {eur(chair.landed, 2)}.</>, ground: "bg-blue-600 text-white lg:pr-[max(2rem,calc((100vw-84rem)/2+2rem))]", tones: ["bg-white text-navy-900", "bg-navy-900 text-white", "bg-emerald-400 text-navy-950"], bar: "margin-regained" },
      ].map((side) => (
        <div key={side.name} className={`px-5 py-6 sm:px-8 sm:py-10 lg:py-12 ${side.ground}`}>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-2xl sm:text-3xl">{side.name}</h2>
              <p className="mt-3 font-display text-[clamp(3.5rem,15vw,7rem)] leading-[0.95] lg:text-[clamp(4.5rem,7.8vw,8rem)] figure-proportional" data-testid={`margin-${side.name}`}>{eur(side.margin, 2)}</p>
              <p className="mt-2 text-lg sm:mt-3 sm:text-xl">gagnés sur une chaise vendue {eur(side.sale, side.sale % 1 ? 2 : 0)}</p>
            </div>
            <Chair className="mt-2 hidden h-36 shrink-0 sm:block lg:hidden xl:block xl:h-44" />
          </div>
          <PriceBar sale={side.sale} margin={side.margin} tones={side.tones} className={side.bar} />
          <p className="mt-3 text-lg sm:mt-5 sm:text-xl">{side.knew}</p>
        </div>
      ))}
    </section>
  );
}
