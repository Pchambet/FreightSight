"use client";

import { useRouter } from "next/navigation";
import { input } from "@/components/layout/AppShell";

/** Some thirty actions are a list to pick from: picking one is asking for it. */
export default function ActionFilter({ value, keep, label, options }: { value: string; keep: Record<string, string>; label: string; options: [string, string][] }) {
  const router = useRouter();
  return (
    <select aria-label={label} value={value} onChange={(e) => router.push(`/audit?${new URLSearchParams({ ...keep, ...(e.target.value ? { action: e.target.value } : {}) })}`)} className={`${input} !w-auto max-w-full`}>
      {options.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
    </select>
  );
}
