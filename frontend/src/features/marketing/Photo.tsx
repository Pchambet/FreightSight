import Image from "next/image";

/** The photographs of Le Havre the home page shows, each with the credit its licence asks for. */
export const PHOTOS = {
  ship: { src: "/photos/port-2000-navire.jpg", alt: "Porte-conteneurs à quai sous les portiques de Port 2000, au Havre", by: "Arizonaman1", licence: "CC0", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.fr", page: "https://commons.wikimedia.org/w/index.php?curid=168842740" },
  cranes: { src: "/photos/port-2000-portiques.jpg", alt: "Portiques levés du terminal à conteneurs de Port 2000, au Havre", by: "Philippe Alès", licence: "CC BY-SA 3.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.fr", page: "https://commons.wikimedia.org/w/index.php?curid=27309309" },
  unloading: { src: "/photos/port-2000-dechargement.jpg", alt: "Portiques bleus au-dessus des conteneurs, à Port 2000, au Havre", by: "Philippe Alès", licence: "CC BY-SA 3.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.fr", page: "https://commons.wikimedia.org/w/index.php?curid=27362648" },
  wake: { src: "/photos/port-2000-sillage.jpg", alt: "Le port du Havre vu de la mer, un porte-conteneurs à quai", by: "Philippe Alès", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/deed.fr", page: "https://commons.wikimedia.org/w/index.php?curid=80461273" },
} as const;

/** A photograph filling the box its parent gives it. */
export default function Photo({ name, sizes, className }: { name: keyof typeof PHOTOS; sizes: string; className?: string }) {
  return <Image src={PHOTOS[name].src} alt={PHOTOS[name].alt} fill sizes={sizes} className={`scroll-drift object-cover ${className ?? ""}`} />;
}

export function PhotoCredits() {
  return (
    <p className="text-sm text-slate-300">
      Photos du Havre&nbsp;:{" "}
      {Object.values(PHOTOS).map((p, i) => (
        <span key={p.src}>{i ? ", " : ""}<a href={p.page} className="underline underline-offset-2 hover:no-underline">{p.by}</a> (<a href={p.licenceUrl} className="underline underline-offset-2 hover:no-underline">{p.licence}</a>)</span>
      ))}
      , Wikimedia Commons.
    </p>
  );
}
