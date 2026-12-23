import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/features/marketing/Logo";
import { frame, pageTitle, primaryButton, textLink } from "@/features/marketing/styles";
import { site } from "@/lib/site";

const title = "Programme pilote";
const description = "Cinq PME importatrices, huit semaines gratuites, leurs vrais dossiers.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${site.url}/design-partner` },
  openGraph: { title: `${title} · FreightSight`, description, url: `${site.url}/design-partner`, siteName: site.name, locale: "fr_FR", type: "website" },
  twitter: { card: "summary_large_image" },
};

const WEEKS = [
  ["Semaine 1", "Vos fichiers sont importés."],
  ["Semaines 2 et 3", "Vrai coût de vos articles, comparé à votre Excel."],
  ["Semaines 4 à 6", "Vos nouvelles factures sont lues à l'arrivée."],
  ["Semaines 7 et 8", "Le bilan chiffré, et votre décision."],
];

const h2 = "font-display text-2xl sm:text-3xl print:text-lg";
const list = "mt-5 space-y-3 text-xl leading-snug print:mt-2 print:space-y-1 print:text-sm";

/** The one page to print and hand over (A4). The site's header and footer hide on paper, hence the logo. */
export default function PilotPage() {
  return (
    <main className={`${frame} pb-24 pt-8 sm:pt-10 print:max-w-none print:p-0`}>
      <div className="mb-4 hidden print:block"><Logo /></div>
      <h1 className={`${pageTitle} print:text-4xl`}>Huit semaines gratuites</h1>
      <p className="mt-5 max-w-[52ch] text-xl leading-snug print:mt-2 print:text-base">Pour cinq PME qui importent de 5 à 60 conteneurs par mois. Sur vos vrais dossiers.</p>

      <div className="mt-12 grid gap-2 lg:grid-cols-2 print:mt-6 print:grid-cols-2">
        <section className="bg-slate-200 p-6 sm:p-10 print:p-5">
          <h2 className={h2}>Vous donnez</h2>
          <ul className={list}>
            <li>Une heure par semaine</li>
            <li>Dix factures de transitaire et cinq commandes</li>
            <li>Un avis franc</li>
          </ul>
        </section>
        <section className="bg-blue-600 p-6 text-white sm:p-10 print:p-5">
          <h2 className={h2}>Vous recevez</h2>
          <ul className={list}>
            <li>Le vrai coût de chaque article</li>
            <li>La lecture de toutes vos factures</li>
            <li>Moitié prix pendant un an sur l&apos;offre Growth</li>
          </ul>
        </section>
      </div>

      <section className="mt-24 print:mt-8">
        <h2 className={h2}>Le déroulé</h2>
        <ol className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4 print:mt-3 print:grid-cols-4 print:gap-4">
          {WEEKS.map(([when, what]) => (
            <li key={when}>
              <h3 className="text-lg font-semibold print:text-sm">{when}</h3>
              <p className="mt-1 text-lg leading-snug print:text-sm">{what}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-20 flex flex-wrap items-center gap-x-6 gap-y-3 print:mt-10">
        <a href={site.bookingUrl} className={`${primaryButton} print:hidden`}>Réserver 20 minutes</a>
        <Link href="/securite" className={`${textLink} print:hidden`}>Vos données</Link>
        <p className="hidden text-sm print:block">Pierre Chambet, fondateur, {site.contactEmail}</p>
      </div>
    </main>
  );
}
