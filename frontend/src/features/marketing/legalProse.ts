import { textLink } from "./styles";

// The typography of the pages made to be read: /securite, /confidentialite, /mentions-legales, /cgv.
export const prose = {
  main: "mx-auto w-full max-w-3xl px-5 pb-28 pt-10 sm:pt-14",
  h1: "font-display text-[clamp(1.875rem,6vw,3.25rem)] leading-[1.05] text-balance",
  updated: "mt-4 text-base text-slate-600",
  lead: "mt-6 text-xl leading-relaxed text-slate-800",
  h2: "mt-14 text-2xl font-semibold tracking-tight",
  h3: "mt-8 text-lg font-semibold",
  p: "mt-3 text-lg leading-relaxed text-slate-800",
  note: "mt-3 text-base leading-relaxed text-slate-700",
  ul: "mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-slate-800",
  link: textLink,
};
