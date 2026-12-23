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
  ["Semaine 1", "Vos commandes et vos conteneurs sont importés depuis vos fichiers."],
  ["Semaines 2 et 3", "Les frais des dossiers récents sont répartis. Premier prix de revient par article, comparé à votre Excel."],
  ["Semaines 4 à 6", "Vos nouvelles factures sont lues au fil de l'eau, et vos conteneurs en cours sont suivis."],
  ["Semaines 7 et 8", "Bilan chiffré : les écarts trouvés, les surestaries évitées, et votre décision sur la suite."],
];

const h2 = "text-2xl font-semibold tracking-tight print:text-base";
const text = "mt-3 text-lg leading-relaxed text-slate-800 print:mt-1 print:text-[11px] print:leading-snug";
const list = `${text} list-disc space-y-2 pl-5 print:space-y-0.5`;

/** The one page to print and hand over (A4). The site's header and footer hide on paper, hence the logo. */
export default function PilotPage() {
  return (
    <main className={`${frame} pb-28 pt-10 sm:pt-14 print:max-w-none print:p-0`}>
      <div className="mb-4 hidden print:block"><Logo /></div>
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-12 lg:items-end print:block">
        <h1 className={`${pageTitle} lg:col-span-8 print:text-3xl`}>Huit semaines sur vos vrais dossiers</h1>
        <p className="text-lg leading-snug text-slate-800 lg:col-span-4 print:mt-2 print:text-sm">Le programme pilote est ouvert à cinq PME qui importent par conteneur. À la fin, vous connaissez le vrai prix de revient de vos articles.</p>
      </div>

      <div className="mt-14 grid gap-2 lg:grid-cols-2 print:mt-5 print:grid-cols-2">
        <section className="bg-slate-100 p-6 sm:p-10 print:p-4">
          <h2 className={h2}>Ce que je vous demande</h2>
          <ul className={list}>
            <li>Une heure par semaine avec moi, pendant huit semaines</li>
            <li>Dix factures de transitaire et cinq commandes, anonymisées si vous préférez</li>
            <li>Vos exports actuels, Sage, EBP, Odoo ou Excel, tels quels</li>
            <li>Un avis franc&nbsp;: ce qui est juste, ce qui ne l&apos;est pas, ce qui manque</li>
          </ul>
        </section>
        <section className="bg-blue-100 p-6 sm:p-10 print:p-4">
          <h2 className={h2}>Ce que vous recevez</h2>
          <ul className={list}>
            <li>Le prix de revient de chaque article, comparé à votre Excel</li>
            <li>Huit semaines gratuites, puis moitié prix pendant douze mois sur l&apos;offre Growth</li>
            <li>La lecture de vos factures PDF et le connecteur Odoo, dès le premier jour</li>
            <li>Le suivi automatique des conteneurs et les alertes par e-mail, activés avec votre pilote</li>
          </ul>
        </section>
      </div>

      <section className="mt-20 print:mt-5">
        <h2 className={h2}>Comment se passent les huit semaines</h2>
        <ol className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4 print:mt-2 print:grid-cols-4 print:gap-4">
          {WEEKS.map(([when, what]) => (
            <li key={when}>
              <h3 className="font-display text-2xl print:text-sm">{when}</h3>
              <p className={text}>{what}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-20 grid gap-x-10 gap-y-12 lg:grid-cols-2 print:mt-5 print:grid-cols-2">
        <section>
          <h2 className={h2}>Pour qui</h2>
          <p className={text}>Une PME qui reçoit de 5 à 60 conteneurs par mois, et dont le dirigeant, le DAF ou le responsable des achats veut un chiffre juste ce trimestre. Mobilier, maison et jardin, pièces, négoce, épicerie fine.</p>
        </section>
        <section>
          <h2 className={h2}>Vos données</h2>
          <p className={text}>Elles sont hébergées à {site.hostingRegion} et séparées de celles des autres sociétés jusque dans la base. Elles n&apos;entraînent aucun modèle et ne sont pas revendues. Vous pouvez les exporter ou les faire supprimer sur simple demande. <Link href="/securite" className={`${textLink} print:hidden`}>Page sécurité</Link></p>
        </section>
      </div>

      <section className="mt-20 flex flex-wrap items-center justify-between gap-x-10 gap-y-6 bg-slate-100 p-6 sm:p-10 print:mt-5 print:p-4">
        <div>
          <h2 className={h2}>Pierre Chambet, fondateur</h2>
          <p className={text}>Ingénieur, seul sur le projet. <span className="hidden print:inline">{site.contactEmail}</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 print:hidden">
          <a href={site.bookingUrl} className={primaryButton}>Réserver 20 minutes</a>
          <a href={site.quickCheckUrl} className={textLink}>Envoyer une facture</a>
        </div>
      </section>
    </main>
  );
}
