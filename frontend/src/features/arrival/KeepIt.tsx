"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useLocale, useTranslations } from "next-intl";
import { onDarkButton } from "@/features/marketing/styles";
import ArrivalTool from "./ArrivalTool";
import { keepDraft } from "./draft";
import SpreadsheetButton from "./SpreadsheetButton";
import { containersOf, type Draft, type Preview } from "./model";

/** On the public page the calculation is the visitor's: they take it away, or open an account that keeps it. */
export default function KeepIt({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return <ArrivalTool title={title} forgets end={({ draft, result }) => <End draft={draft} result={result} />}>{children}</ArrivalTool>;
}

function End({ draft, result }: { draft: Draft; result: Preview | null }) {
  const t = useTranslations("arrival.result");
  const locale = useLocale();
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const [going, setGoing] = useState(false);

  async function keep() {
    setGoing(true);
    // A browser that refuses to store anything (private windows, some companies' settings) still gets its
    // account: only the figures have to be entered again.
    await keepDraft(draft).catch(() => undefined);
    router.push(isSignedIn ? "/start" : "/sign-up?redirect_url=%2Fstart");
  }

  return (
    <>
      {containersOf(draft).length > 1 ? (
        <p className="text-base text-slate-200">{t("severalToKeep")}</p>
      ) : (
        <button type="button" onClick={keep} disabled={!result || going} className={`${onDarkButton} disabled:opacity-60`}>{t("keep")}</button>
      )}
      <SpreadsheetButton result={result} locale={locale} />
    </>
  );
}
