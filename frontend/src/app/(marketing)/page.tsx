import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import Gains from "@/features/demo/Gains";
import { InvoicePaper } from "@/features/demo/InvoiceStep";
import { eur, ratio } from "@/features/demo/format";
import { gains, tour } from "@/features/demo/story";
import BeforeAfter from "@/features/marketing/BeforeAfter";
import LandedCostCalculator from "@/features/marketing/LandedCostCalculator";
import Photo from "@/features/marketing/Photo";
import { darkButton, frame, onDarkButton, primaryButton, sectionTitle, textLink } from "@/features/marketing/styles";
import { site } from "@/lib/site";

const title = "FreightSight · Retrouvez la marge de vos articles importés";
const description =
  "FreightSight lit les factures de votre transitaire et répartit le bateau, le port, la douane et le camion sur chaque article importé. Vous connaissez son vrai prix de revient, et votre vraie marge.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: site.url },
  openGraph: { title, description, url: site.url, siteName: site.name, locale: "fr_FR", type: "website" },
  twitter: { card: "summary_large_image" },
};

const { chairs, tables } = tour.boxes;
const fees = (box: typeof chairs) => Math.round((Number(box.fees) / Number(box.fob)) * 100);

const PLANS = [
  { name: "Starter", price: "299 €", volume: "10 conteneurs par mois", more: "L'essentiel", tone: "bg-slate-200", height: "lg:min-h-[15rem]" },
  { name: "Growth", price: "499 €", volume: "40 conteneurs par mois", more: "Avec le connecteur Odoo", tone: "bg-blue-600 text-white", height: "lg:min-h-[18rem]" },
  { name: "Scale", price: "999 €", volume: "150 conteneurs par mois", more: "Avec le support prioritaire", tone: "bg-navy-900 text-white", height: "lg:min-h-[21rem]" },
];

const QUESTIONS: [string, React.ReactNode][] = [
  ["Faut-il changer de logiciel ?", <>Non. Vos commandes viennent de Sage, EBP, Odoo ou Excel. Avec Odoo Standard, l&apos;import se fait par fichier.</>],
  ["Comment les frais sont-ils répartis ?", <>Au volume, au poids, à la valeur ou à la quantité. Vous choisissez, et vous validez. La TVA reste à part.</>],
  ["Une IA lit-elle mes factures ?", <>Non, ce sont des règles. Il faut le PDF d&apos;origine, pas un scan.</>],
  ["Où vont mes données ?", <>À {site.hostingRegion}, séparées de celles des autres sociétés. Elles n&apos;entraînent aucun modèle. <Link href="/securite" className={textLink}>En savoir plus</Link></>],
];

// No session check here: the public pages run outside the Clerk middleware so that a visitor with no
// cookie — a search engine, a link preview — gets the page itself (see proxy.ts). Someone signed in
// finds "Ouvrir l'application" in the header instead of being redirected.
export default function LandingPage() {
  return (
    <main>
      <div className={`${frame} pb-6 pt-6 sm:pb-10 sm:pt-10`}>
        <h1 className="font-display text-[clamp(2.75rem,8.2vw,7rem)] leading-[0.95]">Retrouvez votre marge</h1>
        <p className="mt-4 max-w-[46ch] text-lg leading-snug sm:mt-6 sm:text-xl">FreightSight lit les factures de votre transitaire et calcule ce que chaque article importé vous rapporte vraiment.</p>
        <div className="mt-4 flex flex-wrap gap-3 sm:mt-6">
          <Link href="/demo" className={primaryButton}>Voir la démo</Link>
          <Link href="/essayer" className={darkButton}>Essayer avec ma facture</Link>
        </div>
      </div>
      <BeforeAfter />

      <section id="calcul" className={`${frame} scroll-mt-16 py-24 lg:py-36`}>
        <LandedCostCalculator example={{ price: String(Number(chairs.fob) / Number(chairs.quantity)), pieces: String(Number(chairs.quantity)), fees: String(Math.round(Number(chairs.fees))), coefficient: ratio(tour.assumed_coefficient) }} />
      </section>

      <section>
        <div className="relative h-[52vw] max-h-[38rem] min-h-64 overflow-hidden"><Photo name="ship" sizes="100vw" /></div>
        <div className={`${frame} grid gap-x-10 gap-y-5 pt-12 lg:grid-cols-12 lg:items-end lg:pt-16`}>
          <h2 className={`${sectionTitle} lg:col-span-7`}>Le bateau facture la place, pas le prix</h2>
          <p className="text-xl leading-snug lg:col-span-5">À place égale, les frais ajoutent {fees(chairs)}&nbsp;% au prix des chaises et {fees(tables)}&nbsp;% à celui des tables. Un seul coefficient se trompe sur les deux.</p>
        </div>
      </section>

      <section className={`${frame} grid gap-x-10 gap-y-10 pt-28 lg:grid-cols-12 lg:pt-40`}>
        <div className="lg:col-span-7">
          <h2 className={sectionTitle}>Retrouvé en trois mois</h2>
          <p className="mb-10 mt-4 text-xl">Exemple sur {gains.containers} conteneurs.</p>
          <Gains />
        </div>
        <div className="relative min-h-72 overflow-hidden lg:col-span-5"><Photo name="cranes" sizes="(min-width: 1024px) 40vw, 100vw" className="object-left" /></div>
      </section>

      <section className="pt-28 lg:pt-40">
        <h2 className={`${sectionTitle} ${frame}`}>De la facture au vrai coût</h2>
        <div className="mt-8 grid lg:mt-12 lg:grid-cols-2">
          <div className="min-w-0 bg-slate-200 px-5 py-10 sm:px-8 lg:py-16 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))] lg:pr-10"><InvoicePaper /></div>
          <div className="flex flex-col justify-center gap-10 bg-navy-900 px-5 py-12 text-white sm:px-8 lg:pl-14 lg:pr-[max(2rem,calc((100vw-84rem)/2+2rem))]">
            {tour.invoice.units.map((u) => (
              <div key={u.description}>
                <p className="font-display text-6xl leading-none figure-proportional sm:text-7xl">{eur(u.unit_landed, 2)}</p>
                <p className="mt-3 text-xl">{u.description}, acheté {eur(u.unit_fob, 2)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="tarifs" className={`${frame} scroll-mt-16 pt-28 lg:pt-40`}>
        <h2 className={sectionTitle}>Huit semaines gratuites</h2>
        <p className="mt-4 text-xl leading-snug">Puis moitié prix pendant un an, pour les cinq premières entreprises. <Link href="/design-partner" className={textLink}>Le programme pilote</Link></p>
        <div className="mt-10 grid gap-2 lg:grid-cols-3 lg:items-end">
          {PLANS.map((p) => (
            <div key={p.name} className={`flex flex-col p-6 sm:p-8 ${p.tone} ${p.height}`}>
              <h3 className="text-xl font-semibold">{p.name}</h3>
              <p className="mt-3 font-display text-6xl leading-none figure-proportional">{p.price}</p>
              <p className="mt-3 text-lg">{p.volume}</p>
              <p className="mt-4 text-lg lg:mt-auto">{p.more}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-base text-slate-700">Prix indicatifs hors taxes, par mois. Au-delà, 8 à 12 € par conteneur.</p>
      </section>

      <section id="questions" className={`${frame} scroll-mt-16 grid gap-x-10 gap-y-8 py-28 lg:grid-cols-12 lg:py-40`}>
        <h2 className={`${sectionTitle} self-start lg:col-span-4`}>Vos questions</h2>
        <div className="space-y-2 lg:col-span-8">
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} name="questions" className="group bg-slate-100 open:bg-blue-100">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 px-5 py-5 text-lg font-medium transition-colors hover:bg-slate-200 group-open:hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600 sm:px-6 sm:text-xl [&::-webkit-details-marker]:hidden">
                {question}
                <span className="relative h-4 w-4 shrink-0" aria-hidden>
                  <span className="absolute inset-x-0 top-[6.5px] h-[3px] bg-current" />
                  <span className="absolute inset-x-0 top-[6.5px] h-[3px] rotate-90 bg-current transition-transform group-open:rotate-0" />
                </span>
              </summary>
              <p className="max-w-[60ch] px-5 pb-6 text-lg leading-relaxed sm:px-6">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="bg-navy-900 text-white">
        <div className="relative h-[40vw] max-h-[30rem] min-h-52 overflow-hidden"><Photo name="wake" sizes="100vw" className="object-[50%_40%]" /></div>
        <div className={`${frame} grid gap-x-10 gap-y-6 py-14 lg:grid-cols-12 lg:py-20`}>
          <h2 className={`${sectionTitle} lg:col-span-6`}>Essayez avec une facture</h2>
          <div className="lg:col-span-6">
            <p className="text-xl leading-relaxed text-slate-100">Le vrai coût de chaque article s&apos;affiche aussitôt, sans compte. Votre facture est lue, puis oubliée.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/essayer" className={onDarkButton}>Déposer une facture</Link>
              <a href={site.bookingUrl} className={`${primaryButton} focus-visible:outline-white`}>Réserver 20 minutes</a>
            </div>
            <p className="mt-8 text-lg leading-relaxed text-slate-200">Je suis Pierre Chambet, ingénieur, et je construis FreightSight seul. Un scan, une facture compliquée&nbsp;? <a href={site.quickCheckUrl} className="font-medium text-white underline underline-offset-4 hover:no-underline">Envoyez-la-moi</a>, je m&apos;en occupe.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
