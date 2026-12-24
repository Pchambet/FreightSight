"use client";

import { useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { input } from "@/components/layout/AppShell";
import ScrollRegion from "@/components/shared/ScrollRegion";
import { previewAllocation } from "@/features/actions";
import { FobMissingLine } from "@/features/report/FobMissing";
import { WithoutChargeLine } from "@/features/report/WithoutCharge";
import type { LandedCostReport } from "@/lib/api/client";
import { USER_METHODS, type CostType } from "@/lib/domain";
import { money, moneyWhole, unitCost } from "@/lib/format";

/** Duty follows each line's customs value, whatever is chosen for the rest; import VAT is in no landed cost. */
const FIXED = new Set(["CUSTOMS_DUTY", "IMPORT_VAT"]);

/** Each article's share of every fee, and what its unit cost would be with another way of sharing them. Nothing is saved. */
export default function AllocationPanel({ containerId, poId, report }: { containerId?: string; poId?: string; report: LandedCostReport }) {
  const t = useTranslations("allocation");
  const type = useTranslations("domain.costType");
  const method = useTranslations("domain.method");
  const locale = useLocale();
  const [chosen, setChosen] = useState("");
  const [preview, setPreview] = useState<LandedCostReport | null>(null);
  const [pending, start] = useTransition();
  // The answer to a choice already changed is dropped: a simulated cost never shows as today's.
  const latest = useRef("");
  const currency = report.base_currency;
  const shown = preview ?? report;
  const types = Object.keys(shown.by_cost_type).filter((code) => code !== "IMPORT_VAT");
  const free = [...new Set(report.costs.map((c) => c.cost_type as string))].filter((code) => !FIXED.has(code));

  const share = (how: string) => {
    setChosen(how);
    latest.current = how;
    if (!how) return setPreview(null);
    start(async () => {
      const r = await previewAllocation({ container_id: containerId, po_id: poId, method_overrides: Object.fromEntries(free.map((code) => [code, how])) });
      if (latest.current !== how) return;
      if (!r.ok) { setChosen(""); setPreview(null); return void toast.error(r.error); }
      setPreview(r.data);
    });
  };
  const cell = "whitespace-nowrap px-3 py-3 text-right tabular-nums last:pr-5";
  const head = "px-3 py-3 text-right align-bottom font-medium last:pr-5";

  if (!shown.lines.length) return <p className="px-5 py-8 text-slate-600">{t("empty")}</p>;
  return (
    <div className={`transition-opacity ${pending ? "opacity-60" : ""}`}>
      {free.length ? (
        <label className="flex flex-wrap items-center gap-3 px-5 py-4 text-base text-slate-700">{t("spread")}
          <select value={chosen} onChange={(e) => share(e.target.value)} className={`${input} !w-auto`}>
            <option value="">{t("asRecorded")}</option>
            {USER_METHODS.map((m) => <option key={m} value={m}>{method(m)}</option>)}
          </select>
        </label>
      ) : null}
      <ScrollRegion label={t("title")}>
        <table className="w-full text-base">
          <thead className="border-b border-slate-200 text-sm text-slate-600">
            <tr>
              <th scope="col" className="py-3 pl-5 pr-3 text-left font-medium">{t("article")}</th>
              {types.map((code) => <th key={code} scope="col" className={head}>{type(code as CostType)}</th>)}
              <th scope="col" className={head}>{t("unitCost")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.lines.map((ln) => (
              <tr key={ln.load_id}>
                <td className="min-w-40 py-3 pl-5 pr-3 font-medium text-slate-900">
                  {ln.description || ln.sku || "—"}
                  <span className="block text-sm font-normal text-slate-500">{poId ? ln.container_number : ln.po_number}</span>
                  {ln.fob_missing ? <FobMissingLine href={`/purchase-orders/${ln.po_id}#taux`} /> : null}
                  <WithoutChargeLine box={ln} />
                </td>
                {types.map((code) => <td key={code} className={`${cell} text-slate-600`}>{ln.by_cost_type[code] ? moneyWhole(ln.by_cost_type[code], currency, locale) : "—"}</td>)}
                <td className={`${cell} font-semibold`}>{ln.without_charge || ln.unit_landed_cost === null ? "—" : unitCost(ln.unit_landed_cost, currency, locale)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-200 font-semibold">
            <tr>
              <th scope="row" className="py-3 pl-5 pr-3 text-left font-semibold">{t("total")}</th>
              {types.map((code) => <td key={code} className={cell}>{money(shown.by_cost_type[code], currency, locale)}</td>)}
              <td className={cell} />
            </tr>
          </tfoot>
        </table>
      </ScrollRegion>
    </div>
  );
}
