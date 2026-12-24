import { useTranslations } from "next-intl";
import { demurrageRelevant, type ContainerMilestone, type DndRisk } from "@/lib/domain";
import { daysUntil } from "@/lib/format";

/** Where the box is, or what it is costing by staying there. Only what presses takes a colour. */
export function ContainerStatus({ container }: { container: { milestone: ContainerMilestone; ata?: string | null; gate_out_at?: string | null; dnd_risk: DndRisk; last_free_day: string | null } }) {
  const t = useTranslations("containers.status");
  const tm = useTranslations("domain.milestone");
  // Recorded from its invoice: it has arrived, though nobody said where it is.
  const milestone = container.ata && ["BOOKED", "GATE_IN_FULL_ORIGIN", "LOADED", "VESSEL_DEPARTED"].includes(container.milestone) ? "VESSEL_ARRIVED" : container.milestone;
  const chip = (late: boolean, text: string) => <span className={`rounded px-2 py-0.5 text-sm font-medium ${late ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>{text}</span>;
  const pressing = ["MEDIUM", "HIGH", "INCURRING"].includes(container.dnd_risk);
  // Out of the terminal, the clock is the carrier's, until the empty box is back.
  if (pressing && container.gate_out_at) return chip(container.dnd_risk === "INCURRING", t(container.dnd_risk === "INCURRING" ? "detention" : "empty"));
  if (!pressing || !demurrageRelevant(container)) return <span className="text-slate-600">{tm(milestone)}</span>;
  const days = daysUntil(container.last_free_day);
  const late = container.dnd_risk === "INCURRING" || (days !== null && days < 0);
  return chip(late, late ? t("late", { days: Math.max(-(days ?? 0), 0) }) : t("left", { days: days ?? 0 }));
}
