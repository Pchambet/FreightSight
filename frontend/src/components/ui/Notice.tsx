import Link from "@/components/ui/AppLink";

/** One line that says why a figure is not whole, and where to fix it. `warn` when something is missing that only a person can give. */
export default function Notice({ children, link, warn = false, className = "" }: { children: React.ReactNode; link?: { href: string; label: string } | null; warn?: boolean; className?: string }) {
  return (
    <p role="note" className={`flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-xl border bg-white px-5 py-3.5 text-base ${warn ? "border-amber-300 text-amber-900" : "border-slate-200 text-slate-700"} ${className}`}>
      <span className="min-w-0">{children}</span>
      {link ? <Link href={link.href} className="font-medium text-blue-700 hover:underline print:hidden">{link.label}</Link> : null}
    </p>
  );
}
