import ContainerView, { BLUE } from "@/features/marketing/ContainerView";
import { count, ratio } from "./format";
import Step from "./Step";
import { tour } from "./story";

// What a 40' high cube holds, filled to the roof.
const CAPACITY_M3 = 76;
const BOXES = [
  { box: tour.boxes.chairs, name: "chaises" },
  { box: tour.boxes.tables, name: "tables en teck" },
];

/** Why one coefficient cannot be right: the same room on the boat, a third of the value inside. */
export default function SpaceStep() {
  return (
    <Step
      title="Le bateau facture la place, pas le prix."
      stage={
        <div className="space-y-8 bg-slate-100 p-6 sm:p-10">
          {BOXES.map(({ box, name }) => (
            <figure key={name}>
              <figcaption className="mb-3 flex items-baseline justify-between gap-4">
                <span className="text-lg">{count(box.quantity)} {name}</span>
                <span className="font-display text-4xl leading-none figure-proportional sm:text-5xl">× {ratio(box.coefficient)}</span>
              </figcaption>
              <ContainerView color={BLUE} pieces={Number(box.quantity)} filled={Number(box.volume_m3) / CAPACITY_M3} label={`Conteneur de 40 pieds chargé de ${count(box.quantity)} ${name}`} />
            </figure>
          ))}
        </div>
      }
    >
      <p>Deux conteneurs aussi pleins, presque le même transport. Mais les chaises valent trois fois moins.</p>
      <p>Avec {ratio(tour.assumed_coefficient)} pour tout, vous vous trompez sur les deux.</p>
    </Step>
  );
}
