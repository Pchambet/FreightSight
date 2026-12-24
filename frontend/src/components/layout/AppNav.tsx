"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, LifeBuoy, Plus, Settings } from "lucide-react";
import { NAV_MAIN, NAV_MORE, type NavItem } from "@/components/layout/navConfig";

const row = "group flex items-center gap-2.5 rounded-md px-2.5 py-2 [@media(max-height:760px)]:py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400";
const idle = "text-slate-300 hover:bg-white/5 hover:text-white";
const current = "bg-white/10 text-white font-medium";

/** The application's navigation, on the navy ground: the sidebar on a desk, the drawer on a phone. */
export default function AppNav({ onNavigate, unreadAlerts = 0, onHelp }: { onNavigate?: () => void; unreadAlerts?: number; onHelp: () => void }) {
  const t = useTranslations("nav");
  const alertsT = useTranslations("alerts");
  const pathname = usePathname();
  const settingsActive = pathname === "/settings";
  const list = useRef<HTMLDivElement>(null);
  // On a short screen the list scrolls: the page you are on is brought into view, not left under the fold.
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  const inMore = NAV_MORE.some((n) => n.match(pathname));
  const item = (n: NavItem) => {
    const active = n.match(pathname);
    const badge = n.badge && unreadAlerts > 0 ? (unreadAlerts > 99 ? "99+" : unreadAlerts) : null;
    return (
      <li key={n.href}>
        {/* With a badge the link's name says what the number counts: read alone, « Alertes 3 » says nothing. */}
        <Link href={n.href} onClick={onNavigate} aria-current={active ? "page" : undefined} aria-label={badge ? alertsT("bell", { count: unreadAlerts }) : undefined} className={`${row} ${active ? current : idle}`}>
          <n.icon className={`w-4 h-4 shrink-0 ${active ? "text-blue-400" : "text-slate-500 group-hover:text-slate-300"}`} aria-hidden />
          <span className="flex-1 truncate">{t(n.key)}</span>
          {badge ? <span className="min-w-5 h-5 px-1.5 rounded-full bg-amber-400 text-navy-950 text-[11px] font-semibold flex items-center justify-center tabular-nums">{badge}</span> : null}
        </Link>
      </li>
    );
  };

  return (
    <nav className="flex flex-1 flex-col gap-5 min-h-0" aria-label={t("main")}>
      <div ref={list} className="flex-1 overflow-y-auto space-y-4 pr-1">
        <Link href="/start" onClick={onNavigate} className="flex items-center justify-center gap-2 rounded-md bg-blue-600 px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300">
          <Plus className="w-4 h-4" aria-hidden />{t("newArrival")}
        </Link>
        <ul className="space-y-0.5">{NAV_MAIN.map(item)}</ul>
        {/* Open by itself on one of its own pages: the place one is in is never hidden. */}
        <details key={String(inMore)} open={inMore} className="group/more">
          <summary className={`${row} ${idle} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
            <ChevronDown className="w-4 h-4 shrink-0 text-slate-500 transition-transform group-open/more:rotate-180" aria-hidden />
            {t("more")}
          </summary>
          <ul className="mt-0.5 space-y-0.5">{NAV_MORE.map(item)}</ul>
        </details>
      </div>

      <ul className="space-y-0.5 border-t border-white/10 pt-3">
        <li>
          <Link href="/settings" onClick={onNavigate} aria-current={settingsActive ? "page" : undefined} className={`${row} ${settingsActive ? current : idle}`}>
            <Settings className={`w-4 h-4 shrink-0 ${settingsActive ? "text-blue-400" : "text-slate-500 group-hover:text-slate-300"}`} aria-hidden />
            {t("settings")}
          </Link>
        </li>
        <li>
          <button type="button" onClick={onHelp} className={`${row} ${idle} w-full text-left`}>
            <LifeBuoy className="w-4 h-4 shrink-0 text-slate-500 group-hover:text-slate-300" aria-hidden />
            {t("help")}
          </button>
        </li>
      </ul>
    </nav>
  );
}
