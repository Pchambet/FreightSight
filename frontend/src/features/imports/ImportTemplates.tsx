"use client";

import { useLocale, useTranslations } from "next-intl";
import { Download } from "lucide-react";
import CollapsibleSection, { folds } from "@/components/shared/CollapsibleSection";
import { downloadImportTemplate } from "@/features/imports/importTemplate";
import type { Schemas } from "@/lib/api/client";

/** An empty file per kind, for whoever has no export to drop. The old one-row-per-order format is still read, no longer offered. */
export default function ImportTemplates({ kinds }: { kinds: Schemas["ImportKindInfo"][] }) {
  const t = useTranslations("imports");
  const locale = useLocale();
  return (
    <div className={folds}>
      <CollapsibleSection title={t("templates")}>
        <ul className="divide-y divide-slate-100">
          {kinds.filter((k) => k.kind !== "LEGACY_PO_CONTAINER").map((k) => (
            <li key={k.kind}>
              <button type="button" onClick={() => downloadImportTemplate(k, locale)} aria-label={t("templateFor", { kind: t(`kind.${k.kind}`) })} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left text-base hover:bg-slate-50">
                {t(`kind.${k.kind}`)}
                <Download className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </CollapsibleSection>
    </div>
  );
}
