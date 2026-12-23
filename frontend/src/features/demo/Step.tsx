import type { ReactNode } from "react";

/** One idea per screen: what is said on the left, what proves it on the right, stacked on a phone. */
export default function Step({ title, children, stage }: { title: ReactNode; children: ReactNode; stage: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-8 lg:grid-cols-[5fr_7fr] lg:items-center lg:gap-14 lg:py-10">
      <div>
        <h1 tabIndex={-1} className="text-3xl font-semibold leading-[1.1] tracking-tight text-balance outline-none sm:text-4xl">{title}</h1>
        <div className="mt-5 space-y-4 text-base leading-relaxed text-slate-600 sm:text-lg">{children}</div>
      </div>
      <div className="min-w-0">{stage}</div>
    </div>
  );
}

export const primaryButton = "inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-base font-medium text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";
export const quietButton = "inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-5 py-2.5 text-base font-medium text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";
