"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { frame, primaryButton, quietButton } from "@/features/marketing/styles";
import { repriced } from "@/features/overview/rows";
import InvoiceStep from "./InvoiceStep";
import MarginStep from "./MarginStep";
import PriceStep from "./PriceStep";
import { board } from "./story";
import YoursStep from "./YoursStep";

// `was`: the address a screen had when the demo held five, in e-mails already sent.
const STEPS = [
  { id: "marge", label: "La marge" },
  { id: "facture", label: "La facture" },
  { id: "prix", label: "Le prix", was: "gains" },
  { id: "vous", label: "Chez vous" },
];

// The step changes through history.pushState, which Next.js follows, never through location.hash: an entry
// Next has not seen is one its router ignores on the way back, and coming back from the audit left the
// audit on screen under the demo's address. pushState tells nobody, hence the event of our own.
const MOVED = "demo:step";
const EVENTS = [MOVED, "popstate", "hashchange"];
const onStepChange = (changed: () => void) => {
  EVENTS.forEach((e) => window.addEventListener(e, changed));
  return () => EVENTS.forEach((e) => window.removeEventListener(e, changed));
};
const goTo = (step: number) => {
  if (!STEPS[step] || step === stepInAddress()) return;
  window.history.pushState(null, "", `#${STEPS[step].id}`);
  window.dispatchEvent(new Event(MOVED));
};
const stepInAddress = () => Math.max(0, STEPS.findIndex((s) => [s.id, s.was].includes(window.location.hash.slice(1))));

/**
 * Four screens, read alone from a link or shown on a call: a margin one believes in, where the money goes,
 * the application's own screen giving it back, then the visitor's own figures. One button, always at the
 * same place, says what it does: it plays what a screen still has to show, then leaves it, and the right
 * arrow does the same. The step lives in the address, so that the browser's back button works and a link
 * can open on the screen that was talked about. Every step stays mounted: going back finds it as it was.
 */
export default function DemoTour() {
  const step = useSyncExternalStore(onStepChange, stepInAddress, () => 0);
  const main = useRef<HTMLElement>(null);
  const [marginShown, setMarginShown] = useState(false);
  const [invoiceRead, setInvoiceRead] = useState(false);
  const [prices, setPrices] = useState<Record<string, string | null>>({});
  const rows = useMemo(() => board.map((r) => (r.sku in prices ? { ...r, ...repriced(r, prices[r.sku]) } : r)), [prices]);
  const toApply = rows.some((r) => r.advised);
  const previous = useRef(step);

  // Read from the address, not from the last render: the address changes at once and the render follows,
  // so a second press in quick succession counted from the screen just left, and was lost.
  const advance = useCallback(() => {
    const step = stepInAddress();
    if (STEPS[step].id === "marge" && !marginShown) return setMarginShown(true);
    if (STEPS[step].id === "facture" && !invoiceRead) return setInvoiceRead(true);
    if (STEPS[step].id === "prix" && toApply) return setPrices((typed) => ({ ...typed, ...Object.fromEntries(rows.filter((r) => r.advised).map((r) => [r.sku, r.advised])) }));
    goTo(step + 1);
  }, [marginShown, invoiceRead, toApply, rows]);
  const next = { marge: marginShown ? null : "Voir la vraie marge", facture: invoiceRead ? null : "Lire la facture", prix: toApply ? "Appliquer les prix" : null }[STEPS[step].id] ?? "Suivant";

  // Before the new screen is painted: after it, the heading could take the focus back from a slider
  // someone had already reached for, and the arrows would turn the page instead of moving the slider.
  useLayoutEffect(() => {
    if (previous.current === step) return;
    previous.current = step;
    window.scrollTo({ top: 0 });
    main.current?.querySelector<HTMLElement>("section:not([hidden]) h1")?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The arrows belong to a slider or a field while one has the focus.
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof HTMLElement && e.target.closest("input"))) return;
      if (e.key === "ArrowRight") advance();
      if (e.key === "ArrowLeft") goTo(stepInAddress() - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance]);

  const screens = [
    <MarginStep key="marge" shown={marginShown} />,
    <InvoiceStep key="facture" read={invoiceRead} />,
    <PriceStep key="prix" rows={rows} onPrice={(sku, price) => setPrices((all) => ({ ...all, [sku]: price }))} />,
    <YoursStep key="vous" />,
  ];
  const follow = (i: number) => (e: MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // a new tab is the browser's business
    e.preventDefault();
    goTo(i);
  };

  return (
    <>
      <main ref={main} className="flex-1">
        {screens.map((screen, i) => <section key={STEPS[i].id} hidden={i !== step} aria-label={STEPS[i].label} className="page-arrives">{screen}</section>)}
      </main>
      <nav aria-label="Étapes de la démo" className="sticky bottom-0 bg-white">
        <div className={`${frame} flex items-center gap-3 py-4 sm:gap-4`}>
          <ol className="flex flex-1 gap-1.5">
            {STEPS.map((s, i) => (
              <li key={s.id} className="flex-1 md:flex-none">
                <a href={`#${s.id}`} onClick={follow(i)} aria-current={i === step ? "step" : undefined} className={`block border-t-4 py-2 text-base md:pr-6 ${i === step ? "border-blue-600 font-medium" : "border-slate-200 text-slate-600 hover:text-slate-900"}`}>
                  <span className="sr-only md:not-sr-only">{s.label}</span>
                </a>
              </li>
            ))}
          </ol>
          {step > 0 ? <a href={`#${STEPS[step - 1].id}`} onClick={follow(step - 1)} className={`${quietButton} max-sm:px-3.5`}><ArrowLeft className="h-5 w-5 sm:hidden" aria-hidden /><span className="max-sm:sr-only">Retour</span></a> : null}
          {step < STEPS.length - 1
            ? <button type="button" onClick={advance} className={`${primaryButton} sm:min-w-52`}>{next}</button>
            : <Link href="/essayer" prefetch className={primaryButton}>Essayer avec ma facture</Link>}
        </div>
      </nav>
    </>
  );
}
