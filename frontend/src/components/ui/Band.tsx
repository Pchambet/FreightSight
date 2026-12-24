/** What a page says first: one figure, a few words, and beside it what follows from it. The same on every page that has one. */
export default function Band({ figure, says, children, aside }: { figure: React.ReactNode; says: React.ReactNode; children?: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="mb-8 grid gap-x-12 gap-y-8 rounded-xl bg-navy-900 p-6 text-white sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="font-display text-[clamp(2.75rem,9vw,4.5rem)] leading-none figure-proportional">{figure}</p>
        <p className="mt-3 text-lg text-slate-200">{says}</p>
        {children}
      </div>
      {aside}
    </section>
  );
}
