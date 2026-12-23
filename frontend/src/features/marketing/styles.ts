// What the public pages share: one frame, one button shape, two heading sizes.
export const frame = "mx-auto w-full max-w-[84rem] px-5 sm:px-8";

const button = "inline-flex items-center justify-center rounded-sm px-5 py-3 text-base font-medium transition-[background-color,transform] duration-150 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2";
export const primaryButton = `${button} bg-blue-600 text-white hover:bg-blue-700 focus-visible:outline-blue-600`;
export const quietButton = `${button} bg-slate-200 text-slate-900 hover:bg-slate-300 focus-visible:outline-blue-600`;
export const darkButton = `${button} bg-navy-900 text-white hover:bg-navy-700 focus-visible:outline-blue-600`;
export const onDarkButton = `${button} bg-white text-navy-900 hover:bg-slate-200 focus-visible:outline-white`;

export const textLink = "font-medium text-blue-700 underline underline-offset-4 hover:no-underline";
export const pageTitle = "font-display text-[clamp(2rem,8vw,4.5rem)] leading-[1.02] text-balance";
export const sectionTitle = "font-display text-[clamp(1.625rem,7.4vw,3.5rem)] leading-[1.05] text-balance";
