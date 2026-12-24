import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import DemoTour from "@/features/demo/DemoTour";
import SiteHeader from "@/features/marketing/SiteHeader";
import { displayFont } from "@/lib/displayFont";
import { site } from "@/lib/site";
import fr from "../../../messages/fr.json";

const title = "Démo · Ce que vos importations vous rapportent vraiment";
const description = "Deux minutes, sans compte : la vraie marge d'un article importé, et ce que cachent les factures d'un transitaire.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${site.url}/demo` },
  openGraph: { title, description, url: `${site.url}/demo`, siteName: site.name, locale: "fr_FR", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function DemoPage() {
  return (
    <div lang="fr" className={`${displayFont.variable} flex min-h-screen flex-col bg-white text-slate-900`}>
      <SiteHeader inDemo />
      {/* The words of the application's table and of its fields, and nothing else of the dictionary. */}
      <NextIntlClientProvider locale="fr" messages={{ common: { estimated: fr.common.estimated }, overview: { prices: fr.overview.prices }, arrival: { goods: fr.arrival.goods } }}>
        <DemoTour />
      </NextIntlClientProvider>
    </div>
  );
}
