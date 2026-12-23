import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DEMO_COMPANY, demoAudit } from "@/features/demo/story";
import AuditSheet from "@/features/report/AuditSheet";
import PrintButton from "@/features/report/PrintButton";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Démo · L'audit d'un trimestre d'importations",
  description: "Le document qu'un importateur reçoit : marges réelles, anomalies de facturation, retards au port, et la preuve de chaque chiffre.",
  alternates: { canonical: `${site.url}/demo/audit` },
};

/** The document of the audit offer, drawn by the very component that draws a customer's. */
export default function DemoAuditPage() {
  return (
    <div lang="fr" className="min-h-screen bg-slate-100 print:bg-white">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex h-14 max-w-[56rem] items-center justify-between gap-3 px-4">
          <Link href="/demo#anomalies" className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900"><ArrowLeft className="h-4 w-4" aria-hidden />Revenir à la démo</Link>
          <div className="flex items-center gap-3">
            {/* On a phone the row has room for the way back and the next step, not for a printer. */}
            <div className="hidden sm:block"><PrintButton label="Imprimer" /></div>
            <Link href="/demo#vous" className="rounded-md bg-blue-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-blue-700">Le même sur vos factures</Link>
          </div>
        </div>
      </header>
      <main className="px-4 py-8 print:p-0">
        <AuditSheet locale="fr" audit={demoAudit} header={{ issuer: DEMO_COMPANY, generatedAt: demoAudit.as_of, sampleData: true }} />
      </main>
    </div>
  );
}
