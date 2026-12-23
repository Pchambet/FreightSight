import { count, eur, ratio } from "./format";
import Step from "./Step";
import type { Tour } from "./story";

type Box = Tour["boxes"]["chairs"];

// A 40' high cube, inside: 12.03 m long, 2.69 m high, about 76 m³. Drawn at 50 units per metre.
const LENGTH = 602;
const HEIGHT = 135;
const CAPACITY_M3 = 76;

const volume = (box: Box) => `${count(box.volume_m3)}\u00a0m³`;

/** The box from the side, filled to the volume its goods really take: one tile per piece. */
function Container({ id, box, rows }: { id: string; box: Box; rows: number }) {
  const filled = (Number(box.volume_m3) / CAPACITY_M3) * LENGTH;
  const columns = Number(box.quantity) / rows;
  const w = filled / columns;
  const h = HEIGHT / rows;
  return (
    <svg viewBox={`-6 -6 ${LENGTH + 12} ${HEIGHT + 20}`} className="block w-full" role="img" aria-label={`Conteneur 40 pieds chargé de ${count(box.quantity)} articles, ${volume(box)} occupés`}>
      <defs>
        <pattern id={id} width={w} height={h} patternUnits="userSpaceOnUse">
          <rect x={0.6} y={0.6} width={w - 1.2} height={h - 1.2} rx={1} className="fill-blue-600" />
        </pattern>
      </defs>
      <rect x={-4} y={-4} width={LENGTH + 8} height={HEIGHT + 8} rx={3} className="fill-white stroke-navy-900" strokeWidth={4} />
      <rect width={filled} height={HEIGHT} fill={`url(#${id})`} />
      {[0, LENGTH - 26].map((x) => <rect key={x} x={x} y={HEIGHT + 6} width={26} height={7} className="fill-navy-900" />)}
    </svg>
  );
}

/** Why one coefficient cannot be right: the same room on the boat, a third of the value inside. */
export default function SpaceStep({ tour }: { tour: Tour }) {
  const { chairs, tables } = tour.boxes;
  const widest = Number(tables.fob) + Number(tables.fees);
  const boxes = [
    { id: "demo-chairs", box: chairs, rows: 10, name: "chaises" },
    { id: "demo-tables", box: tables, rows: 5, name: "tables en teck" },
  ];
  return (
    <Step
      title={<>Le bateau facture la place. Votre coefficient regarde le prix.</>}
      stage={
        <div className="space-y-6 rounded-2xl bg-slate-100 p-5 sm:px-8 sm:py-6">
          {boxes.map(({ id, box, rows, name }) => (
            <figure key={id} className="mx-auto [@media(max-height:760px)]:lg:max-w-[29rem]">
              <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 text-sm text-slate-600">
                <span><strong className="text-base font-semibold text-slate-900">{count(box.quantity)} {name}</strong>, {volume(box)}</span>
                <span>Vrai coefficient <strong className="text-2xl font-semibold text-slate-900 figure-proportional">{ratio(box.coefficient)}</strong></span>
              </figcaption>
              <Container id={id} box={box} rows={rows} />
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
