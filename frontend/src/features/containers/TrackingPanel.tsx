"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { btnPrimary, input, label } from "@/components/layout/AppShell";
import { subscribeTracking, unsubscribeTracking, updateContainer } from "@/features/actions";
import type { ContainerResponse, Schemas } from "@/lib/api/client";
import { dateShort } from "@/lib/format";
import { MILESTONES, type ContainerMilestone } from "@/lib/domain";
import { containerTypeOptions } from "@/lib/containerTypes";

function toDateInput(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

export default function TrackingPanel({ container, subscription }: { container: ContainerResponse; subscription: Schemas["TrackingSubscriptionResponse"] | null }) {
  const t = useTranslations("tracking");
  const locale = useLocale();
  const milestoneLabel = useTranslations("domain.milestone");
  const typeLabel = useTranslations("domain.containerType");
  const [milestone, setMilestone] = useState<ContainerMilestone>(container.milestone);
  const [discharged, setDischarged] = useState(toDateInput(container.discharged_at));
  const [freeDays, setFreeDays] = useState(container.free_days_demurrage?.toString() ?? "");
  const [isoType, setIsoType] = useState(container.iso_type ?? "");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const save = () =>
    startTransition(async () => {
      const result = await updateContainer(container.id, {
        milestone,
        discharged_at: discharged ? `${discharged}T12:00:00Z` : null,
        free_days_demurrage: freeDays === "" ? null : Number(freeDays),
        iso_type: isoType || null,
      });
      if (!result.ok) return void toast.error(result.error);
      toast.success(t("saved"));
      router.refresh();
    });

  const subscribe = () =>
    startTransition(async () => {
      const r = subscription ? await unsubscribeTracking(container.id) : await subscribeTracking(container.id);
      if (!r.ok) return void toast.error(r.error);
      toast.success(subscription ? t("unsubscribed") : t("subscribeDone"));
      router.refresh();
    });
  const providerLabel = (p: string) => (t.has(`provider.${p}`) ? t(`provider.${p}`) : p);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className={label} htmlFor="milestone">{t("milestone")}</label>
          <select id="milestone" value={milestone} onChange={(e) => setMilestone(e.target.value as ContainerMilestone)} className={input}>
            {MILESTONES.map((m) => <option key={m} value={m}>{milestoneLabel(m)}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="discharged">{t("dischargedOn")}</label>
          <input id="discharged" type="date" value={discharged} onChange={(e) => setDischarged(e.target.value)} className={input} />
        </div>
        <div>
          <label className={label} htmlFor="freedays">{t("freeDays")}</label>
          <input id="freedays" type="number" min={0} max={60} placeholder={t("freeDaysPlaceholder")} value={freeDays} onChange={(e) => setFreeDays(e.target.value)} className={input} />
        </div>
        <div>
          <label className={label} htmlFor="iso-type">{t("containerType")}</label>
          <select id="iso-type" value={isoType} onChange={(e) => setIsoType(e.target.value)} className={input}>
            <option value="">{t("containerTypeUnset")}</option>
            {containerTypeOptions(container.iso_type).map((c) => <option key={c} value={c}>{typeLabel.has(c as never) ? typeLabel(c as never) : c}</option>)}
          </select>
        </div>
      </div>
      {container.gate_out_at ? <p className="text-base text-slate-600">{t("gateOutOn", { date: dateShort(container.gate_out_at, locale) })}</p> : null}
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={save} disabled={pending} className={btnPrimary}>{t("save")}</button>
        <button type="button" onClick={subscribe} disabled={pending} className="text-base text-blue-700 hover:underline">{subscription ? t("unsubscribe") : t("subscribe")}</button>
        {subscription ? <span className="text-sm text-slate-600">{t("subscribed", { provider: providerLabel(subscription.provider) })}</span> : null}
      </div>
      {/* subscription.last_error is a raw provider string (Terminal49/Shipsgo failure detail, sometimes with an
          internal hostname) — never shown verbatim, until the API gives the failure a code a sentence can be written for. */}
      {subscription?.last_error ? <p className="text-base text-red-700">{t("lastAttemptFailed")}</p> : null}
    </div>
  );
}
