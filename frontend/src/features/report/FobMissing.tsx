import Link from "@/components/ui/AppLink";
import { useTranslations } from "next-intl";
import Notice from "@/components/ui/Notice";

/**
 * Why a figure built on the goods' value reads "—": lines whose order has no exchange rate, counted by
 * the API (`fob_missing_lines`). Said next to the figure, never left for the reader to guess. `href`
 * leads to where the rate is set, `orders` names the orders when the page knows them; a page read outside the application (a shared link) passes none.
 */
export default function FobMissing({ lines, orders = [], href = "/purchase-orders", className = "" }: { lines: number | null | undefined; orders?: string[]; href?: string | null; className?: string }) {
  const t = useTranslations("fobMissing");
  return lines ? <Notice warn link={href ? { href, label: t("setRate") } : null} className={className}>{orders.length ? t("orders", { count: orders.length, orders: orders.join(", ") }) : t("total", { count: lines })}</Notice> : null;
}

/** The same, for one line or one row of a table: a few words under the dash. */
export function FobMissingLine({ href }: { href?: string | null }) {
  const t = useTranslations("fobMissing");
  return (
    <span className="block text-sm font-normal text-amber-800">
      {href ? <Link href={href} className="underline underline-offset-2 hover:no-underline">{t("line")}</Link> : t("line")}
    </span>
  );
}
