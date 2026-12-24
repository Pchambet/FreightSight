import { getLocale, getTranslations } from "next-intl/server";
import AddEventForm from "@/features/containers/AddEventForm";
import type { EtaHistoryResponse, TrackingEventResponse } from "@/lib/api/client";
import { dateTimeShort } from "@/lib/format";

/** What happened to the box, newest first, and the times its arrival was put back. */
export default async function TimelinePanel({ containerId, events, etaHistory }: { containerId: string; events: TrackingEventResponse[]; etaHistory: EtaHistoryResponse[] }) {
  const [t, code, locale] = await Promise.all([getTranslations("timeline"), getTranslations("domain.milestone"), getLocale()]);
  const ordered = [...events].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const moved = etaHistory.filter((h) => h.previous_eta).sort((a, b) => b.recorded_at.localeCompare(a.recorded_at));

  return (
    <div className="space-y-5 border-t border-slate-200 pt-5">
      {ordered.length ? (
        <ol className="divide-y divide-slate-100 text-base">
          {ordered.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-6 py-2.5">
              <span className={e.is_estimate ? "text-slate-500" : "font-medium text-slate-900"}>
                {e.code === "UNKNOWN" && e.raw_description ? e.raw_description : code(e.code)}
                <span className="font-normal text-slate-500">{[e.location_name ?? e.location_unlocode, [e.vessel_name, e.voyage].filter(Boolean).join(" ")].filter(Boolean).map((v) => `, ${v}`).join("")}</span>
              </span>
              <span className="text-slate-600 tabular-nums">{e.is_estimate ? `${t("estimate")} ` : ""}{dateTimeShort(e.occurred_at, locale)}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {moved.length ? (
        <ul className="space-y-1.5 text-base">
          {moved.map((h) => (
            <li key={h.id} className={`tabular-nums ${h.severity === "warning" ? "text-amber-800" : "text-slate-600"}`}>{t("etaChange", { from: dateTimeShort(h.previous_eta!, locale), to: dateTimeShort(h.eta, locale) })}</li>
          ))}
        </ul>
      ) : null}
      <AddEventForm containerId={containerId} />
    </div>
  );
}
