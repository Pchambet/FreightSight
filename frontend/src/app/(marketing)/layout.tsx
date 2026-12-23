import Link from "next/link";
import AccountLink from "@/features/marketing/AccountLink";
import Logo from "@/features/marketing/Logo";
import MobileNav from "@/features/marketing/MobileNav";
import { frame } from "@/features/marketing/styles";
import { displayFont } from "@/lib/displayFont";
import { site } from "@/lib/site";

const NAV = [
  { href: "/demo", label: "Démo" },
  { href: "/#methode", label: "Méthode" },
  { href: "/#tarifs", label: "Tarifs" },
  { href: "/#questions", label: "Questions" },
  { href: "/securite", label: "Sécurité" },
];

// A legal page is linked only once it is published (lib/site.ts): a link to a 404 would be worse than none.
const LEGAL = [
  ...(site.legalNoticePublished ? [{ href: "/mentions-legales", label: "Mentions légales" }] : []),
  { href: "/confidentialite", label: "Confidentialité" },
  ...(site.termsPublished ? [{ href: "/cgv", label: "CGV" }] : []),
];

const footerLink = "hover:underline underline-offset-4";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div lang="fr" className={`${displayFont.variable} flex min-h-screen flex-col bg-white text-slate-900`}>
      <header className="sticky top-0 z-20 bg-white print:hidden">
        <div className={`${frame} flex h-16 items-center gap-2 lg:gap-8`}>
          <Link href="/" aria-label="FreightSight, accueil"><Logo /></Link>
          <nav aria-label="Navigation principale" className="hidden items-center gap-6 text-base lg:flex">
            {NAV.map((n) => <Link key={n.href} href={n.href} className="text-slate-700 hover:text-blue-700">{n.label}</Link>)}
          </nav>
          <div className="ml-auto flex items-center gap-1 text-base sm:gap-6">
            <AccountLink className="hidden text-slate-700 hover:text-blue-700 lg:inline-flex" />
            <a href={site.bookingUrl} className="inline-flex items-center whitespace-nowrap rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium sm:px-4 sm:text-base text-white transition-colors hover:bg-navy-700">Réserver<span className="hidden sm:inline">&nbsp;20 minutes</span></a>
            <MobileNav items={NAV} />
          </div>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="bg-navy-950 text-base text-slate-200 print:hidden">
        <div className={`${frame} grid gap-x-10 gap-y-8 py-12 sm:grid-cols-2 lg:grid-cols-12`}>
          <p className="sm:col-span-2 lg:col-span-5"><strong className="font-semibold text-white">FreightSight</strong> calcule le vrai prix de revient des articles importés. Le service est jeune et ouvert à cinq entreprises pilotes. Les montants affichés sur ce site sont des exemples.</p>
          <nav aria-label="Pages" className="flex flex-col gap-2 lg:col-span-3 lg:col-start-7">
            <Link href="/demo" className={footerLink}>Démo</Link>
            <Link href="/surestaries" className={footerLink}>Calculateur de surestaries</Link>
            <Link href="/design-partner" className={footerLink}>Programme pilote</Link>
            <Link href="/securite" className={footerLink}>Sécurité et données</Link>
          </nav>
          <div className="flex flex-col gap-2 lg:col-span-3">
            <a href={site.quickCheckUrl} className={footerLink}>Envoyer une facture</a>
            <a href={site.bookingUrl} className={footerLink}>Réserver 20 minutes</a>
            <nav aria-label="Informations légales" className="flex flex-col gap-2">
              {LEGAL.map((l) => <Link key={l.href} href={l.href} className={footerLink}>{l.label}</Link>)}
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
