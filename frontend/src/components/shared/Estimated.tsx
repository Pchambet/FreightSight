import { useTranslations } from "next-intl";

/** « ≈ », before an amount no invoice has settled yet. */
export default function Estimated({ when = true }: { when?: boolean }) {
  const t = useTranslations("common");
  return when ? <span title={t("estimated")} className="font-normal text-slate-500">≈ <span className="sr-only">{t("estimated")}</span></span> : null;
}
