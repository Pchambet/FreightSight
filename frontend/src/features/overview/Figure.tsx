"use client";

import { useEffect, useRef, useState } from "react";

/** A figure that moves to its new value instead of jumping: one sees what the click has just done. */
export default function Figure({ cents: target, currency, locale }: { cents: number; currency: string; locale: string }) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (start === target) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const at = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const part = still ? 1 : Math.min(1, (now - at) / 450);
      from.current = Math.round(start + (target - start) * (1 - (1 - part) ** 3));
      setShown(from.current);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  const words = (n: number) => new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(Math.round(n / 100));
  return <><span aria-hidden>{words(shown)}</span><span className="sr-only">{words(target)}</span></>;
}
