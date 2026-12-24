import type { ReactNode } from "react";
import { frame } from "@/features/marketing/styles";

/**
 * One idea per screen: a sentence on the left, what proves it on the right, stacked on a phone. Both start at
 * the top, where the next screen will: nothing jumps from one click to the next.
 */
export default function Step({ title, children, stage }: { title: ReactNode; children: ReactNode; stage: ReactNode }) {
  return (
    <div className={`${frame} grid gap-6 py-6 sm:gap-8 lg:grid-cols-12 lg:gap-10 lg:pb-6 lg:pt-[13vh]`}>
      <div className="lg:col-span-5">
        <h1 tabIndex={-1} className="font-display text-[clamp(1.875rem,3.4vw,3rem)] leading-[1.06] text-balance outline-none">{title}</h1>
        <div className="mt-5 max-w-[34rem] space-y-5 text-lg leading-relaxed text-slate-800 lg:text-xl">{children}</div>
      </div>
      <div className="min-w-0 lg:col-span-7">{stage}</div>
    </div>
  );
}
