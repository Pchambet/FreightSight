import type { Metadata } from "next";
import Link from "next/link";
import DemoTour from "@/features/demo/DemoTour";
import { DEMO_COMPANY, tour } from "@/features/demo/story";
import Logo from "@/features/marketing/Logo";
import { displayFont } from "@/lib/displayFont";
import { site } from "@/lib/site";
import fr from "../../../messages/fr.json";

const title = "Démo · Ce que vos importations vous coûtent vraiment";
const description = "Deux minutes, sans compte : la vraie marge d'un article importé, et ce que cachent les factures d'un transitaire.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${site.url}/demo` },
  openGraph: { title, description, url: `${site.url}/demo`, siteName: site.name, locale: "fr_FR", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function DemoPage() {
  const costTypes = Object.fromEntries(tour.invoice.lines.map(({ cost_type }) => [cost_type, fr.domain.costType[cost_type as keyof typeof fr.domain.costType]]));
  return (
    <div lang="fr" className={`${displayFont.variable} flex min-h-screen flex-col bg-white text-slate-900`}>
      <header className="border-b border-slate-200">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/" aria-label="FreightSight, accueil"><Logo /></Link>
          <p className="text-right text-xs text-slate-500 sm:text-sm">{DEMO_COMPANY}, société fictive.<span className="hidden sm:inline"> Chiffres calculés par l&apos;application.</span></p>
        </div>
      </header>
      <DemoTour tour={tour} costTypes={costTypes} />
    </div>
  );
}
