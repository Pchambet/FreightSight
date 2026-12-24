import { BarChart3, ClipboardList, Container, LayoutDashboard, Receipt, type LucideIcon } from "lucide-react";

export type NavKey = "overview" | "containers" | "invoices" | "purchaseOrders" | "reports";

export type NavItem = {
  href: string;
  key: NavKey;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
};

const under = (...roots: string[]) => (p: string) => roots.some((root) => p === root || p.startsWith(`${root}/`));

/**
 * What someone opens the application for, in five places. Everything else is reached from the one it
 * belongs to: a month and the report from the analyses, a file from the orders, the history from the settings.
 */
export const NAV: NavItem[] = [
  { href: "/overview", key: "overview", icon: LayoutDashboard, match: under("/overview", "/skus") },
  { href: "/containers", key: "containers", icon: Container, match: under("/containers", "/container") },
  { href: "/invoices", key: "invoices", icon: Receipt, match: under("/invoices") },
  { href: "/purchase-orders", key: "purchaseOrders", icon: ClipboardList, match: under("/purchase-orders", "/imports") },
  { href: "/reports", key: "reports", icon: BarChart3, match: under("/reports", "/periods", "/cost-audit") },
];
