import type { Metadata } from "next";
import Link from "@/components/ui/AppLink";
import { getLocale, getTranslations } from "next-intl/server";
import LoadSampleDataButton from "@/features/containers/LoadSampleDataButton";
import RecordIt from "@/features/arrival/RecordIt";
import { textLink } from "@/features/marketing/styles";
import { api } from "@/lib/api/client";
import { displayFont } from "@/lib/displayFont";
import { decimalDisplay } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("arrival");
  return { title: t("title") };
}

/** Where a new company lands, and where every new arrival starts: the screen of the public trial, that records. */
export default async function StartPage({ searchParams }: { searchParams: Promise<{ invoice?: string }> }) {
  const [{ invoice }, t, locale, containers, org] = await Promise.all([searchParams, getTranslations("arrival"), getLocale(), api.GET("/api/v1/containers"), api.GET("/api/v1/organization")]);
  const said = org.data?.settings.assumed_coefficient;
  // An invoice of the inbox whose container is not known yet: its arrival starts from it.
  const open = invoice && /^[0-9a-f-]{36}$/i.test(invoice) ? { url: `/api/invoices/${invoice}/document`, name: "facture.pdf" } : undefined;
  const empty = containers.data?.length === 0;
  return (
    <div className={`${displayFont.variable} bg-white p-5 sm:p-8`}>
      <RecordIt open={open} usual={typeof said === "string" ? decimalDisplay(said, locale) : ""} title={<h1 className="font-display text-3xl leading-tight text-balance sm:text-4xl">{t("title")}</h1>}>
        <p className="text-base text-slate-700">
          {t.rich("other", {
            import: (chunks) => <Link href="/imports/new" className={textLink}>{chunks}</Link>,
            erp: (chunks) => <Link href="/settings#erp" className={textLink}>{chunks}</Link>,
          })}
        </p>
        {empty ? <LoadSampleDataButton /> : null}
      </RecordIt>
    </div>
  );
}
