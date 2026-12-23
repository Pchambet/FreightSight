import ContainerView, { BLUE } from "@/features/marketing/ContainerView";
import { count, eur, ratio } from "./format";
import Step from "./Step";
import type { Tour } from "./story";

type Box = Tour["boxes"]["chairs"];

// What a 40' high cube holds, filled to the roof.
const CAPACITY_M3 = 76;

const volume = (box: Box) => `${count(box.volume_m3)}\u00a0m³`;

/** Why one coefficient cannot be right: the same room on the boat, a third of the value inside. */
export default function SpaceStep({ tour }: { tour: Tour }) {
  const { chairs, tables } = tour.boxes;
  const widest = Number(tables.fob) + Number(tables.fees);
  const boxes = [
    { box: chairs, name: "chaises" },
    { box: tables, name: "tables en teck" },
  ];
  return (
    <Step
      title={<>Le bateau facture la place. Votre coefficient regarde le prix.</>}
      stage={
        <div className="space-y-6 rounded-2xl bg-slate-100 p-5 sm:px-8 sm:py-6">
          {boxes.map(({ box, name }) => (
            <figure key={name} className="mx-auto [@media(max-height:760px)]:lg:max-w-[29rem]">
              <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 text-sm text-slate-600">
                <span><strong className="text-base font-semibold text-slate-900">{count(box.quantity)} {name}</strong>, {volume(box)}</span>
                <span>Vrai coefficient <strong className="text-2xl font-semibold text-slate-900 figure-proportional">{ratio(box.coefficient)}</strong></span>
              </figcaption>
              <ContainerView color={BLUE} pieces={Number(box.quantity)} filled={Number(box.volume_m3) / CAPACITY_M3} label={`Conteneur de 40 pieds chargé de ${count(box.quantity)} ${name}, ${volume(box)} occupés`} />
              <div className="mt-2 flex h-4 gap-0.5" aria-hidden>
                <div className="rounded-l bg-slate-400" style={{ width: `${(Number(box.fob) / widest) * 100}%` }} />
                <div className="rounded-r bg-viz-delivery" style={{ width: `${(Number(box.fees) / widest) * 100}%` }} />
              </div>
              <div className="mt-1 flex flex-wrap gap-x-5 text-sm text-slate-600">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-slate-400" aria-hidden />{eur(box.fob)} de marchandise</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-viz-delivery" aria-hidden />{eur(box.fees)} de frais</span>
              </div>
            </figure>
          ))}
        </div>
      }
    >
      <p>Ces deux conteneurs sont aussi pleins l&apos;un que l&apos;autre. Les faire venir coûte un prix proche&nbsp;: {eur(chairs.fees)} et {eur(tables.fees)}.</p>
      <p>Mais les chaises valent trois fois moins que les tables. Rapportés à leur prix, leurs frais pèsent donc bien plus lourd&nbsp;: il aurait fallu multiplier par {ratio(chairs.coefficient)}, pas par {ratio(tour.assumed_coefficient)}.</p>
      <p className="text-slate-900">Un seul coefficient pour tout le catalogue se trompe sur presque chaque article.</p>
    </Step>
  );
}
