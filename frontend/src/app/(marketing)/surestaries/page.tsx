import type { Metadata } from "next";
import Link from "next/link";
import DemurrageCalculator from "@/features/marketing/DemurrageCalculator";
import { frame, pageTitle, sectionTitle, textLink } from "@/features/marketing/styles";
import { site } from "@/lib/site";

const title = "Calculateur de surestaries";
const description = "Ce que coûte un conteneur resté trop longtemps au port, au Havre, à Marseille-Fos, à Anvers et à Rotterdam.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${site.url}/surestaries` },
  openGraph: { title: `${title} · FreightSight`, description, url: `${site.url}/surestaries`, siteName: site.name, locale: "fr_FR", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function DemurragePage() {
  return (
    <main>
      <div className={`${frame} grid gap-x-10 gap-y-6 pb-10 pt-10 sm:pt-14 lg:grid-cols-12 lg:items-end`}>
        <h1 className={`${pageTitle} lg:col-span-8`}>Ce que coûte un conteneur en retard</h1>
        <p className="text-lg leading-snug text-slate-800 lg:col-span-4">Passé la franchise, la compagnie facture chaque jour au port&nbsp;: ce sont les surestaries. Estimez les vôtres.</p>
      </div>
      <div className="bg-blue-600 py-10 text-white sm:py-14"><div className={frame}><DemurrageCalculator /></div></div>
      <div className={`${frame} grid gap-x-10 gap-y-6 py-20 lg:grid-cols-12 lg:py-28`}>
        <h2 className={`${sectionTitle} lg:col-span-5`}>D&apos;où viennent ces montants</h2>
        <div className="space-y-4 text-lg leading-relaxed text-slate-800 lg:col-span-7">
          <p>Des barèmes d&apos;import publiés par CMA CGM, MSC et Maersk pour 2026, pour un conteneur sec de 40 pieds, en jours calendaires. La franchise est souvent de sept jours. C&apos;est un ordre de grandeur&nbsp;: votre contrat ou votre transitaire peut prévoir autre chose.</p>
          <p>S&apos;y ajoutent la détention, quand le conteneur vide est rendu trop tard, et le stockage facturé par le terminal.</p>
          <p>FreightSight calcule le dernier jour gratuit de chaque conteneur et affecte les surestaries payées aux articles qu&apos;il transportait. <Link href="/demo" className={textLink}>Voir la démo</Link></p>
        </div>
      </div>
    </main>
  );
}
