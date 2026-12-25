import Link from "next/link";
import Logo from "@/components/ui/Logo";
import SiteHeader from "@/features/marketing/SiteHeader";
import { frame } from "@/features/marketing/styles";
import { displayFont } from "@/lib/displayFont";
import { site } from "@/lib/site";

// A legal page is linked only once it is published (lib/site.ts): a link to a 404 would be worse than none.
const LEGAL = [
  { href: "/confidentialite", label: "Confidentialité" },
  ...(site.legalNoticePublished ? [{ href: "/mentions-legales", label: "Mentions légales" }, { href: "/mentions-legales#photos", label: "Crédits photo" }] : []),
  ...(site.termsPublished ? [{ href: "/cgv", label: "CGV" }] : []),
];

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div lang="fr" className={`${displayFont.variable} flex min-h-screen flex-col bg-white text-slate-900`}>
      <SiteHeader />
      <div className="flex-1">{children}</div>
      <footer className="bg-navy-950 text-base text-slate-300 print:hidden">
        <div className={`${frame} flex pt-10`}><Link href="/"><Logo onDark /></Link></div>
        <div className={`${frame} flex flex-wrap gap-x-7 gap-y-3 pb-10 pt-6 [&_a:hover]:text-white [&_a:hover]:underline [&_a]:underline-offset-4`}>
          <Link href="/design-partner">Programme pilote</Link>
          <Link href="/surestaries">Calculateur de surestaries</Link>
          <Link href="/securite">Sécurité</Link>
          <nav aria-label="Informations légales" className="contents">
            {LEGAL.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          </nav>
          <span className="sm:ml-auto">Montants donnés en exemple</span>
        </div>
      </footer>
    </div>
  );
}
