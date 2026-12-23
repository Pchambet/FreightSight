const NBSP = "\u00a0";
const fr = (digits: number) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** The demo is written in French whatever the visitor's browser says, like the rest of the public site. */
export const eur = (n: number | string, digits = 0) => `${fr(digits).format(Number(n))}${NBSP}€`;
export const ratio = (n: number | string) => fr(2).format(Number(n));
export const percent = (n: number | string) => `${fr(1).format(Number(n))}${NBSP}%`;
/** A whole amount as people type or paste it: "1 000 000", "1.000.000", "1000000,50" (the cents are dropped). */
export const wholeNumber = (typed: string) => Number(typed.replace(/[.,]\d{1,2}$/, "").replace(/\D/g, ""));
export const count = (n: number | string) => fr(0).format(Number(n));
