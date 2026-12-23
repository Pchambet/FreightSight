import Image from "next/image";
import { prose } from "./legalProse";

/** The photographs of Le Havre the home page shows, with the credits their licences ask for (/mentions-legales). */
export const PHOTOS = {
  ship: { src: "/photos/port-2000-navire.jpg", alt: "Porte-conteneurs à quai sous les portiques de Port 2000, au Havre", by: "Arizonaman1", licence: "CC0", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.fr", page: "https://commons.wikimedia.org/w/index.php?curid=168842740" },
  cranes: { src: "/photos/port-2000-portiques.jpg", alt: "Portiques levés du terminal à conteneurs de Port 2000, au Havre", by: "Philippe Alès", licence: "CC BY-SA 3.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.fr", page: "https://commons.wikimedia.org/w/index.php?curid=27309309" },
  wake: { src: "/photos/port-2000-sillage.jpg", alt: "Le port du Havre vu de la mer, un porte-conteneurs à quai", by: "Philippe Alès", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/deed.fr", page: "https://commons.wikimedia.org/w/index.php?curid=80461273" },
} as const;

/** A photograph filling the box its parent gives it. */
export default function Photo({ name, sizes, className }: { name: keyof typeof PHOTOS; sizes: string; className?: string }) {
  return <Image src={PHOTOS[name].src} alt={PHOTOS[name].alt} fill sizes={sizes} className={`scroll-drift object-cover ${className ?? ""}`} />;
}

export function PhotoCredits() {
  return (
    <ul className={prose.ul}>
      {Object.values(PHOTOS).map((p) => (
        <li key={p.src}><a href={p.page} className={prose.link}>{p.alt}</a>, {p.by}, <a href={p.licenceUrl} className={prose.link}>{p.licence}</a>, Wikimedia Commons</li>
      ))}
    </ul>
  );
}
