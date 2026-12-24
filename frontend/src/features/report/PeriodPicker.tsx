"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { btnSecondary, input } from "@/components/layout/AppShell";
import { AUDIT_PRESETS, type AuditPreset } from "@/features/report/auditPeriods";

/** One list of periods; two dates only for whoever wants their own. The address holds the choice. */
export default function PeriodPicker({ path, keep = {}, all = false, value, from = "", to = "" }: { path: string; keep?: Record<string, string>; all?: boolean; value: AuditPreset | "custom" | null; from?: string; to?: string }) {
  const t = useTranslations("costAudit.presets");
  const router = useRouter();
  const [choosing, setChoosing] = useState(value === "custom");
  const [pending, start] = useTransition();
  const go = (next: Record<string, string>) => {
    const query = new URLSearchParams({ ...keep, ...next }).toString();
    start(() => router.push(query ? `${path}?${query}` : path));
  };
  return (
    <div className={`flex flex-wrap items-center gap-2 transition-opacity print:hidden ${pending ? "opacity-60" : ""}`}>
      <select
        aria-label={t("label")}
        value={choosing ? "custom" : (value ?? "all")}
        onChange={(e) => {
          const next = e.target.value;
          setChoosing(next === "custom");
          if (next !== "custom") go(next === "all" ? {} : { preset: next });
        }}
        className={`${input} !w-auto`}
      >
        {all ? <option value="all">{t("all")}</option> : null}
        {AUDIT_PRESETS.map((p) => <option key={p} value={p}>{t(p)}</option>)}
        <option value="custom">{t("custom")}</option>
      </select>
      {choosing ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            go({ from: String(f.get("from")), to: String(f.get("to")) });
          }}
        >
          <input name="from" type="date" required defaultValue={from} aria-label={t("from")} className={`${input} !w-auto`} />
          <input name="to" type="date" required defaultValue={to} aria-label={t("to")} className={`${input} !w-auto`} />
          <button type="submit" className={btnSecondary}>{t("apply")}</button>
        </form>
      ) : null}
    </div>
  );
}
