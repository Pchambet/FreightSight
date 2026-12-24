"use client";

import { useTranslations } from "next-intl";
import type { Preview } from "./model";
import { download, spreadsheet } from "./spreadsheet";

const COLUMNS = ["label", "quantity", "price", "fees", "landed", "sale", "margin", "pct"] as const;

export default function SpreadsheetButton({ result, locale }: { result: Preview | null; locale: string }) {
  const t = useTranslations("arrival.result");
  return (
    <button
      type="button"
      disabled={!result}
      onClick={() => result && download(spreadsheet(result, locale, COLUMNS.map((c) => t(`column.${c}`))), locale === "fr" ? "vraie-marge.csv" : "real-margin.csv")}
      className="self-center px-3 py-2 text-base font-medium underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-white"
    >
      {t("csv")}
    </button>
  );
}
