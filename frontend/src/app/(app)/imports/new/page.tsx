import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/AppShell";
import ApiErrorNotice from "@/components/shared/ApiErrorNotice";
import Breadcrumb from "@/components/shared/Breadcrumb";
import ImportWizard from "@/features/imports/ImportWizard";
import { api, problemMessage } from "@/lib/api/client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("imports");
  return { title: t("title") };
}

/** A preview refused for a reason the screen already says in its own words, or shows as its report. */
const SAID_BY_THE_SCREEN = new Set(["MAPPING_INCOMPLETE", "NO_VALID_ROWS"]);

/**
 * One file, once it is dropped: its columns, its preview, then what it did. Without one — the links that
 * send here for a kind of file (`?kind=`) included — the place to drop it is /imports, whatever it is.
 */
export default async function ImportFilePage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const { job } = await searchParams;
  if (!job) redirect("/imports");
  const [res, kindsRes, org, t, ti] = await Promise.all([
    api.GET("/api/v1/imports/{import_id}", { params: { path: { import_id: job } } }),
    api.GET("/api/v1/imports/kinds"),
    api.GET("/api/v1/organization"),
    getTranslations("importWizard"),
    getTranslations("imports"),
  ]);
  const file = res.data;
  // Removed, taken back or never there: nothing is left to show about it.
  if (file ? file.undone_at : res.response.status === 404 || res.response.status === 422) redirect("/imports");
  const kinds = kindsRes.data;
  if (!file || !kinds) {
    return (
      <>
        <Breadcrumb backHref="/imports" backLabel={ti("title")} />
        <PageHeader title={ti("title")} />
        <ApiErrorNotice error={res.error ?? kindsRes.error} retryHref={`/imports/new?job=${encodeURIComponent(job)}`} />
      </>
    );
  }
  // A preview refused as a whole is about the columns: said there, in the reader's language, for as
  // long as the import holds that refusal — a file dropped a moment ago, or one taken up again.
  const refused = file.status === "PARSED" && file.report.code && !SAID_BY_THE_SCREEN.has(file.report.code) ? await problemMessage(file.report, t("mapping.failed")) : null;
  return (
    <>
      <Breadcrumb backHref="/imports" backLabel={ti("title")} />
      {/* Keyed by the file and what it is read as: read as another kind, it starts from its new columns. */}
      <ImportWizard key={`${file.id}:${file.kind}`} kinds={kinds} initialJob={file} initialMappingError={refused} baseCurrency={org.data?.base_currency ?? "EUR"} />
    </>
  );
}
