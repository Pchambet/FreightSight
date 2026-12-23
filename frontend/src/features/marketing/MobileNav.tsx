"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AccountLink from "@/features/marketing/AccountLink";
import { Menu, X } from "lucide-react";

type NavItem = { href: string; label: string };

/**
 * Burger menu for the marketing header below lg (1024px). At 390px the nav links, "Se connecter" and the
 * booking button don't fit on one row, and at 768px the links alone made the page scroll sideways: a
 * page a DSI looks for (Sécurité) was out of reach. Moving the links in here is what keeps the booking
 * button on a single line.
 */
export default function MobileNav({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-nav-panel"
        aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
        className="-mr-2 rounded-sm p-2 text-slate-900 hover:bg-slate-100"
      >
        {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>
      {open && (
        <div id="mobile-nav-panel" className="absolute inset-x-0 top-16 bg-white shadow-pop">
          <nav aria-label="Menu" className="flex flex-col px-5 pb-6 pt-2 text-xl font-medium sm:px-8">
            {items.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="py-3 text-slate-900 hover:text-blue-700">
                {n.label}
              </Link>
            ))}
            <AccountLink onClick={() => setOpen(false)} className="py-3 text-slate-900 hover:text-blue-700" />
          </nav>
        </div>
      )}
    </div>
  );
}
