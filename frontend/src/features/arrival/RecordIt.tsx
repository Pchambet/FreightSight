"use client";

import Link from "@/components/ui/AppLink";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { onDarkButton } from "@/features/marketing/styles";
import { MAX_UPLOAD_BYTES } from "@/lib/uploads";
import ArrivalTool from "./ArrivalTool";
import { dropDraft, keptDraft } from "./draft";
import { containersOf, isStarted, isUncounted, request, type Draft, type Preview } from "./model";
import { recordArrival } from "./record";
import SpreadsheetButton from "./SpreadsheetButton";

/** In the application the calculation is recorded: the order, its container, the charges, the documents. */
export default function RecordIt({ title, open, usual, children }: { title: React.ReactNode; usual?: string; open?: { url: string; name: string }; children?: React.ReactNode }) {
  // What was calculated before the account existed is waiting in this browser: undefined until it was looked for.
  const [kept, setKept] = useState<Draft | null | undefined>(undefined);
  useEffect(() => { void keptDraft().then(setKept); }, []);
  if (kept === undefined) return <div className="min-h-[30rem]">{title}</div>;
  return <ArrivalTool title={title} open={open} usual={usual} initial={(!open && kept) || undefined} end={({ draft, result }) => <End draft={draft} result={result} />}>{children}</ArrivalTool>;
}

const tidy = (typed: string) => typed.replace(/[\s-]/g, "").toUpperCase();

function End({ draft, result }: { draft: Draft; result: Preview | null }) {
  const t = useTranslations("arrival.result");
  const tg = useTranslations("arrival.goods");
  const locale = useLocale();
  const router = useRouter();
  const [saving, start] = useTransition();
  const [typed, setTyped] = useState<string | null>(null);
  const [existing, setExisting] = useState<string | null>(null);
  const boxes = containersOf(draft);
  const number = tidy(typed ?? boxes[0] ?? "");
  const valid = /^[A-Z]{4}\d{7}$/.test(number);
  // Two arrivals of « Article 1 » would become one article in the catalogue, and a scan nobody typed would
  // leave its costs behind: both are asked for before anything is written.
  const uncounted = draft.invoices.find(isUncounted);
  const missing = uncounted ? t("typeCharges", { name: uncounted.file!.name }) : draft.goods.some((g) => isStarted(g) && !g.label.trim()) ? t("nameGoods") : null;

  const save = () =>
    start(async () => {
      const asked = request(draft, (n) => tg("unnamed", { n }));
      if (!asked) return;
      const form = new FormData();
      const invoices = draft.invoices.filter((i) => i.charges.some((c) => c.amount.trim()));
      let files = 0;
      const sent = asked.invoices.map((invoice, i) => {
        const { reading, file } = invoices[i];
        if (file) form.append("files", file, file.name);
        return { ...invoice, vendor: reading?.vendor ?? null, invoice_number: reading?.invoice_number ?? null, currency: reading?.currency, total: reading?.total ?? null, subtotal: reading?.subtotal ?? null, file: file ? files++ : null };
      });
      if (invoices.reduce((sum, i) => sum + (i.file?.size ?? 0), 0) > MAX_UPLOAD_BYTES) return void toast.error(t("tooHeavy"));
      form.append("payload", JSON.stringify({ container_number: number, currency: asked.currency, assumed_coefficient: asked.assumed_coefficient, goods: asked.goods, invoices: sent }));
      const r = await recordArrival(form).catch(() => ({ ok: false as const, error: t("failed"), existingId: undefined }));
      if (!r.ok) {
        setExisting(r.existingId ?? null);
        return void toast.error(r.error);
      }
      await dropDraft();
      toast.success(t("saved"));
      router.push("/overview");
    });

  if (boxes.length > 1) {
    return (
      <>
        <p className="text-base text-slate-200">{t.rich("severalContainers", { containers: (chunks) => <Link href="/containers" className="font-medium text-white underline underline-offset-4">{chunks}</Link>, link: (chunks) => <Link href="/invoices" className="font-medium text-white underline underline-offset-4">{chunks}</Link> })}</p>
        <SpreadsheetButton result={result} locale={locale} />
      </>
    );
  }
  return (
    <>
      <label className="text-base">{t("container")}
        <input value={typed ?? boxes[0] ?? ""} autoComplete="off" maxLength={14} placeholder="MSCU1234567" aria-invalid={number !== "" && !valid} onChange={(e) => { setTyped(e.target.value); setExisting(null); }} className="mt-1 w-full rounded-sm bg-white/10 px-3 py-2.5 text-lg uppercase outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-white aria-invalid:ring-2 aria-invalid:ring-red-400" />
      </label>
      {!valid ? <p className="text-base text-slate-200">{t("containerHint")}</p> : null}
      {missing ? <p className="text-base text-slate-200 [overflow-wrap:anywhere]">{missing}</p> : null}
      {existing ? <Link href={`/container/${existing}`} className="text-base font-medium underline underline-offset-4">{t("openExisting")}</Link> : null}
      <button type="button" onClick={save} disabled={!result || !valid || missing !== null || saving} className={`${onDarkButton} disabled:opacity-60`}>{t(saving ? "saving" : "save")}</button>
      <SpreadsheetButton result={result} locale={locale} />
    </>
  );
}
