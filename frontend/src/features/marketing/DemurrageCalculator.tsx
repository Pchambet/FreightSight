"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Link2 } from "lucide-react";

/**
 * Order-of-magnitude demurrage for a 40' dry container, calendar days after free time, from the
 * 2026 public import tariffs of the main carriers calling at these ports (CMA CGM, MSC, Maersk).
 * Detention (the container not returned to the depot) and terminal storage come on top. This is
 * the single source of truth for any demurrage tariff quoted on the site.
 */
const PORTS = {
  ANR: { label: "Anvers", tiers: [60, 95, 145] },
  LEH: { label: "Le Havre", tiers: [55, 85, 130] },
  RTM: { label: "Rotterdam", tiers: [65, 100, 150] },
  MRS: { label: "Marseille-Fos", tiers: [55, 85, 130] },
} as const;
type PortCode = keyof typeof PORTS;

function perContainer(days: number, tiers: readonly number[]): number {
  let total = 0;
  for (let d = 1; d <= days; d++) total += d <= 5 ? tiers[0] : d <= 10 ? tiers[1] : tiers[2];
  return total;
}

const eur = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

type Figures = { port: PortCode; containers: number; days: number };

/** A shared link's own figures (/surestaries?port=ANR&c=3&d=6), each one only if it makes sense. */
function fromQuery(search: string): Figures {
  const q = new URLSearchParams(search);
  const port = q.get("port");
  const c = Number(q.get("c"));
  const d = Number(q.get("d"));
  return {
    port: port && port in PORTS ? (port as PortCode) : "ANR",
    containers: c >= 1 && c <= 200 ? c : 3,
    days: d >= 1 && d <= 60 ? d : 6,
  };
}

const noSubscription = () => () => {};

/**
 * Rendered on the server with the default figures; a shared link's figures are read from the address
 * once the page runs in a browser, and the calculator starts again from them. Read with
 * useSearchParams, the calculator needed a Suspense boundary of its own, streamed in a second pass;
 * React 19.2 reveals such a segment on an animation frame, which a tab loaded in the background never
 * gets, so hydration took the boundary over and a hidden copy of the calculator, with the same ids,
 * stayed after `</main>` (`div#S:0[hidden]`). Harmless to a reader — the visible copy comes first —
 * but a boundary the calculator never needed.
 */
export default function DemurrageCalculator() {
  const search = useSyncExternalStore(noSubscription, () => window.location.search, () => "");
  return <Calculator key={search} initial={fromQuery(search)} />;
}

function Calculator({ initial }: { initial: Figures }) {
  const [port, setPort] = useState<PortCode>(initial.port);
  const [containers, setContainers] = useState(initial.containers);
  const [days, setDays] = useState(initial.days);
  const [copied, setCopied] = useState(false);

  const tiers = PORTS[port].tiers;
  const one = perContainer(days, tiers);
  const total = one * containers;

  async function share() {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams({ port, c: String(containers), d: String(days) }).toString();
    window.history.replaceState(null, "", url.toString());
    try { await navigator.clipboard.writeText(url.toString()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked: the URL bar already holds the link */ }
  }

  const field = "mt-1.5 w-full rounded-sm bg-slate-100 px-3 py-2.5 text-xl font-semibold outline-none hover:bg-slate-200/70 focus:ring-2 focus:ring-blue-600";
  const label = "block text-sm text-slate-700";
  const warned = perContainer(Math.max(0, days - 3), tiers) * containers;

  return (
    <div data-ui className="grid gap-8 lg:grid-cols-12 lg:gap-10">
      <div className="grid content-start gap-4 rounded-sm bg-white p-4 text-slate-900 sm:p-6 lg:col-span-5">
        <div>
          <label className={label} htmlFor="dd-port">Port de déchargement</label>
          <select id="dd-port" className={field} value={port} onChange={(e) => setPort(e.target.value as PortCode)}>
            {Object.entries(PORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 items-end gap-3">
          <div>
            <label className={label} htmlFor="dd-c">Conteneurs</label>
            <input id="dd-c" type="number" min={1} max={200} inputMode="numeric" className={field} value={containers} onChange={(e) => setContainers(Math.max(1, Math.min(200, Number(e.target.value) || 1)))} />
          </div>
          <div>
            <label className={label} htmlFor="dd-d">Jours après la franchise</label>
            <input id="dd-d" type="number" min={1} max={60} inputMode="numeric" className={field} value={days} onChange={(e) => setDays(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} />
          </div>
        </div>
        <p className="text-base leading-relaxed text-slate-700">À {PORTS[port].label}&nbsp;: {tiers[0]}&nbsp;€ par jour les cinq premiers jours, {tiers[1]}&nbsp;€ du sixième au dixième, {tiers[2]}&nbsp;€ ensuite.</p>
      </div>
      <div className="lg:col-span-7" aria-live="polite">
        <p className="text-base text-blue-50">Surestaries estimées</p>
        <p className="font-display text-[clamp(3.5rem,14vw,8rem)] leading-none figure-proportional" data-testid="demurrage-total">{eur(total)}</p>
        <p className="mt-5 max-w-[46ch] text-lg leading-snug sm:text-xl">
          Soit {eur(one)} par conteneur pour {days} jour{days > 1 ? "s" : ""} de trop. Prévenu trois jours plus tôt, vous auriez payé {warned ? eur(warned) : "zéro"}, soit {eur(total - warned)} de moins.
        </p>
        <button type="button" onClick={share} className="mt-6 inline-flex items-center gap-2 text-base font-medium underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
          {copied ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}{copied ? "Lien copié" : "Copier le lien vers ce calcul"}
        </button>
      </div>
    </div>
  );
}
