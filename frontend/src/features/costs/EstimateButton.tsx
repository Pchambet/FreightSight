"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { applyEstimates } from "@/features/actions";
import type { Schemas } from "@/lib/api/client";

/** Fills in, from the company's own rates, the fees no invoice has come for yet; says which ones it could not. */
export default function EstimateButton({ containerId }: { containerId: string }) {
  const t = useTranslations("estimates");
  const type = useTranslations("domain.costType");
  const scope = useTranslations("domain.costScope");
  const basis = useTranslations("rateCards.basisLabel");
  const router = useRouter();
  const [pending, start] = useTransition();

  // The API says why with a code and the card's scope or basis; the sentence is the reader's language.
  const reason = (s: Schemas["EstimateSkip"]) => {
    const key = `skipped.${s.code}`;
    if (!t.has(key as never)) return t("skipped.other", { code: s.code });
    return t(key as never, { scope: s.scope ? scope(s.scope as never) : "", basis: s.basis ? basis(s.basis as never) : "" } as never);
  };
  const apply = () =>
    start(async () => {
      const r = await applyEstimates(containerId);
      if (!r.ok) return void toast.error(r.error);
      // Goods that owe no duty lack nothing: worth a word only when there was nothing else to estimate.
      const all = Object.entries(r.data.skipped);
      const skipped = all.filter(([, s]) => s.code !== "DUTY_FREE");
      if (!r.data.created && !skipped.length) toast.info(t(all.length ? "dutyFree" : "noRateCards"));
      else if (skipped.length)
        toast.warning(t("appliedSkipped", { created: r.data.created, skipped: skipped.length }), {
          description: <ul className="space-y-0.5">{skipped.map(([code, s]) => <li key={code}>{t("skippedLine", { type: type.has(code as never) ? type(code as never) : code, reason: reason(s) })}</li>)}</ul>,
          duration: 10000,
        });
      else toast.success(t("applied", { created: r.data.created }));
      router.refresh();
    });
  return <button type="button" onClick={apply} disabled={pending} className="block w-full border-t border-slate-100 px-5 py-3.5 text-left text-base font-medium text-blue-700 hover:bg-slate-50 disabled:opacity-60 print:hidden">{t("apply")}</button>;
}
