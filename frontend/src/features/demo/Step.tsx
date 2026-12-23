import type { ReactNode } from "react";

/** One idea per screen: what is said on the left, what proves it on the right, stacked on a phone. */
export default function Step({ title, children, stage }: { title: ReactNode; children: ReactNode; stage: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-8 lg:grid-cols-[5fr_7fr] lg:items-center lg:gap-14 lg:py-10">
      <div>
        <h1 tabIndex={-1} className="font-display text-3xl leading-[1.08] text-balance outline-none sm:text-4xl">{title}</h1>
        <div className="mt-5 space-y-4 text-base leading-relaxed text-slate-600 sm:text-lg">{children}</div>
      </div>
      <div className="min-w-0">{stage}</div>
    </div>
  );
}
