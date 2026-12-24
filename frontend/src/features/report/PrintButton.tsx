"use client";

import { btnSecondary } from "@/components/layout/AppShell";

/** The browser's own print dialog is the PDF export: "Save as PDF" is one of its printers everywhere. */
export default function PrintButton({ label, className = btnSecondary }: { label: string; className?: string }) {
  return <button type="button" onClick={() => window.print()} className={className}>{label}</button>;
}
