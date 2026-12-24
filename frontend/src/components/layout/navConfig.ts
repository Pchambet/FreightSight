import { BarChart3, ClipboardList, Container, FileSearch, History, LayoutDashboard, LockKeyhole, Receipt, Upload, type LucideIcon } from "lucide-react";

export type NavKey = "overview" | "reports" | "periods" | "costAudit" | "containers" | "purchaseOrders" | "invoices" | "imports" | "audit";

export type NavItem = {
  href: string;
  key: NavKey;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
};

const under = (root: string) => (p: string) => p === root || p.startsWith(`${root}/`);

/** What someone opens the application for: what do I earn on each article, from which box, with which invoice. */
export const NAV_MAIN: NavItem[] = [
  { href: "/overview", key: "overview", icon: LayoutDashboard, match: (p) => under("/overview")(p) || under("/skus")(p) },
  { href: "/containers", key: "containers", icon: Container, match: (p) => p === "/containers" || p.startsWith("/container/") },
  { href: "/invoices", key: "invoices", icon: Receipt, match: under("/invoices") },
];

/** The rest of the work, folded until it is needed: orders, analyses, closing, and where the data came from. The bell holds the alerts. */
export const NAV_MORE: NavItem[] = [
  { href: "/purchase-orders", key: "purchaseOrders", icon: ClipboardList, match: under("/purchase-orders") },
  { href: "/reports", key: "reports", icon: BarChart3, match: under("/reports") },
  { href: "/cost-audit", key: "costAudit", icon: FileSearch, match: under("/cost-audit") },
  { href: "/periods", key: "periods", icon: LockKeyhole, match: under("/periods") },
  { href: "/imports", key: "imports", icon: Upload, match: under("/imports") },
  { href: "/audit", key: "audit", icon: History, match: under("/audit") },
];
