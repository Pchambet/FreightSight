"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

/** Around several sections: one list, not a pile of cards. */
export const folds = "overflow-hidden rounded-xl border border-slate-200 bg-white [&>*]:rounded-none [&>*]:border-0 [&>*:not(:first-child)]:border-t [&>*:not(:first-child)]:border-slate-200";

/**
 * Secondary content: visible on demand so the primary story stays above the fold.
 *
 * `defaultOpen` is read once. A page often opens a section while it is empty ("no rate card yet"):
 * passed straight to `<details open>`, the refresh that follows the first addition flipped it to
 * false and closed the section on the person who had just filled it. The state is kept here instead,
 * and follows the browser's own toggles (a click, a link to its anchor).
 */
export default function CollapsibleSection({
  title,
  hint,
  defaultOpen = false,
  children,
  id,
}: {
  title: string;
  hint?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  id?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details id={id} open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="group bg-white rounded-lg border border-slate-200 overflow-hidden">
      <summary className="flex items-center justify-between gap-3 px-5 py-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500">
        <div>
          <span className="text-base font-medium text-slate-900">{title}</span>
          {hint ? <span className="block text-sm text-slate-500 mt-0.5">{hint}</span> : null}
        </div>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-slate-100">{children}</div>
    </details>
  );
}
