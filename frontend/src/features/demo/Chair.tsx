/** The chair of the story, drawn from the front: the visitor is asked about an object, not a reference. */
export default function Chair({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 150" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M38 86 36 132M82 86l2 46" className="stroke-slate-400" strokeWidth={5} />
      <path d="M36 72V14q0-8 8-8h32q8 0 8 8v58" className="stroke-navy-900" strokeWidth={6} />
      <path d="M37 24h46M37 40h46M37 56h46" className="stroke-navy-900" strokeWidth={5} />
      <path d="M30 72h60l8 14H22z" className="fill-navy-900 stroke-navy-900" strokeWidth={5} />
      <path d="M26 88 20 145M94 88l6 57" className="stroke-navy-900" strokeWidth={6} />
    </svg>
  );
}
