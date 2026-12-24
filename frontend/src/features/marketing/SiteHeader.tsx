import Link from "next/link";
import { X } from "lucide-react";
import { site } from "@/lib/site";
import AccountLink from "./AccountLink";
import Logo from "./Logo";
import MobileNav from "./MobileNav";
import { frame } from "./styles";

const NAV = [
  { href: "/", label: "Accueil" },
  { href: "/demo", label: "Démo" },
  { href: "/essayer", label: "Essayer" },
  { href: "/#tarifs", label: "Tarifs" },
  { href: "/#questions", label: "Questions" },
];
const action = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:px-4 sm:text-base";

/**
 * The same way around on every public page. Inside the demo, its button is the way out, and the link to the
 * demo is left out: a router link to the page one is on changes the address without telling DemoTour.
 */
export default function SiteHeader({ inDemo = false }: { inDemo?: boolean }) {
  const items = inDemo ? NAV.filter((n) => n.href !== "/demo") : NAV;
  return (
    <header className="sticky top-0 z-20 bg-white print:hidden">
      <div className={`${frame} flex h-16 items-center gap-2 lg:gap-8`}>
        <Link href="/" aria-label="FreightSight, accueil"><Logo /></Link>
        <nav aria-label="Navigation principale" className="hidden items-center gap-6 text-base lg:flex">
          {items.map((n) => <Link key={n.href} href={n.href} className="text-slate-700 hover:text-blue-700">{n.label}</Link>)}
        </nav>
        <div className="ml-auto flex items-center gap-1 text-base sm:gap-6">
          <AccountLink className="hidden text-slate-700 hover:text-blue-700 lg:inline-flex" />
          {inDemo
            ? <Link href="/" className={`${action} bg-slate-200 text-slate-900 hover:bg-slate-300`}><X className="h-4 w-4" aria-hidden />Quitter<span className="hidden sm:inline">la démo</span></Link>
            : <a href={site.bookingUrl} className={`${action} bg-navy-900 text-white hover:bg-navy-700`}>Réserver<span className="hidden sm:inline">20 minutes</span></a>}
          <MobileNav items={items} />
        </div>
      </div>
    </header>
  );
}
