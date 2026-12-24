"use client";

import { useEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { btnSecondary } from "@/components/layout/AppShell";

export const menuItem = "block w-full rounded-md px-3 py-2 text-left text-base text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

/** Several things of one kind behind one word: closed by a choice, by Escape, or by a click elsewhere. */
export default function Menu({ label, children }: { label: string; children: React.ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const el = box.current;
      if (!el?.open || (e instanceof KeyboardEvent ? e.key !== "Escape" : el.contains(e.target as Node))) return;
      el.open = false;
      if (e instanceof KeyboardEvent) el.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, []);
  return (
    <details ref={box} className="group/menu relative">
      <summary className={`${btnSecondary} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>{label}<ChevronDown className="ml-1.5 h-4 w-4 transition-transform group-open/menu:rotate-180" aria-hidden /></summary>
      <div onClick={() => { if (box.current) box.current.open = false; }} className="z-50 rounded-lg border border-slate-200 bg-white p-1 shadow-pop max-sm:fixed max-sm:inset-x-4 max-sm:bottom-4 sm:absolute sm:right-0 sm:mt-1 sm:w-max sm:min-w-full">{children}</div>
    </details>
  );
}
