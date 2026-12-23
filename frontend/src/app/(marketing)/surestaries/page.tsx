import type { Metadata } from "next";
import DemurrageCalculator from "@/features/marketing/DemurrageCalculator";
import { frame, pageTitle } from "@/features/marketing/styles";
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
      <h1 className={`${frame} ${pageTitle} pb-10 pt-8 sm:pt-10`}>Ce que coûte un conteneur en retard</h1>
      <div className="bg-blue-600 py-10 text-white sm:py-14"><div className={frame}><DemurrageCalculator /></div></div>
      <p className={`${frame} py-12 text-lg leading-relaxed text-slate-800`}>
        <span className="block max-w-[68ch]">Ordre de grandeur pour un 40 pieds après la franchise, d&apos;après les barèmes 2026 de CMA CGM, MSC et Maersk. Détention et stockage s&apos;y ajoutent.</span>
      </p>
    </main>
  );
}
