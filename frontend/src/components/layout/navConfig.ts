import { BarChart3, Bell, ClipboardList, Container, FileSearch, History, LayoutDashboard, LockKeyhole, Receipt, Tags, Upload, type LucideIcon } from "lucide-react";

export type NavKey = "overview" | "reports" | "skus" | "periods" | "costAudit" | "containers" | "purchaseOrders" | "invoices" | "alerts" | "imports" | "audit";

export type NavItem = {
  href: string;
  key: NavKey;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
  badge?: boolean;
};

const under = (root: string) => (p: string) => p === root || p.startsWith(`${root}/`);

/** What someone opens the application for: what do I earn, on which article, from which box, with which invoice. */
export const NAV_MAIN: NavItem[] = [
  { href: "/overview", key: "overview", icon: LayoutDashboard, match: under("/overview") },
  { href: "/skus", key: "skus", icon: Tags, match: under("/skus") },
  { href: "/containers", key: "containers", icon: Container, match: (p) => p === "/containers" || p.startsWith("/container/") },
  { href: "/invoices", key: "invoices", icon: Receipt, match: under("/invoices") },
];

/** The rest of the work, folded until it is needed: orders, analyses, closing, and where the data came from. */
export const NAV_MORE: NavItem[] = [
  { href: "/purchase-orders", key: "purchaseOrders", icon: ClipboardList, match: under("/purchase-orders") },
  { href: "/reports", key: "reports", icon: BarChart3, match: under("/reports") },
  { href: "/cost-audit", key: "costAudit", icon: FileSearch, match: under("/cost-audit") },
  { href: "/periods", key: "periods", icon: LockKeyhole, match: under("/periods") },
  { href: "/alerts", key: "alerts", icon: Bell, match: under("/alerts"), badge: true },
  { href: "/imports", key: "imports", icon: Upload, match: under("/imports") },
  { href: "/audit", key: "audit", icon: History, match: under("/audit") },
];
