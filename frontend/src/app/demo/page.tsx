import type { Metadata } from "next";
import Link from "next/link";
import { Ship } from "lucide-react";
import DemoTour from "@/features/demo/DemoTour";
import { DEMO_COMPANY, tour } from "@/features/demo/story";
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
    <div lang="fr" className="flex min-h-screen flex-col bg-white text-slate-900">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/" className="flex items-center gap-2">
            <span className="rounded-md bg-blue-600 p-1.5"><Ship className="h-4 w-4 text-white" aria-hidden /></span>
            <span className="text-lg font-semibold tracking-tight">Freight<span className="text-blue-600">Sight</span></span>
          </Link>
          <p className="text-right text-xs text-slate-500 sm:text-sm">{DEMO_COMPANY}, société fictive.<span className="hidden sm:inline"> Chiffres calculés par l&apos;application.</span></p>
        </div>
      </header>
      <DemoTour tour={tour} costTypes={costTypes} />
    </div>
  );
}
