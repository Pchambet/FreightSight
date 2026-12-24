import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import KeepIt from "@/features/arrival/KeepIt";
import { frame, pageTitle } from "@/features/marketing/styles";
import { site } from "@/lib/site";
import fr from "../../../../messages/fr.json";

const title = "Votre vraie marge, à partir d'une facture";
const description = "Déposez la facture de votre transitaire : le vrai coût et la vraie marge de chaque article s'affichent aussitôt. Sans compte.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${site.url}/essayer` },
  openGraph: { title, description, url: `${site.url}/essayer`, siteName: site.name, locale: "fr_FR", type: "website" },
};

/** The product itself, open to anyone: the same screen the application uses, with its words and nothing else of the dictionary. */
export default function TryPage() {
  return (
    <main className={`${frame} pb-24 pt-6 sm:pt-10`}>
      <NextIntlClientProvider locale="fr" messages={{ arrival: fr.arrival, domain: { costType: fr.domain.costType } }}>
        <KeepIt title={<h1 className={pageTitle}>Votre vraie marge</h1>} />
      </NextIntlClientProvider>
    </main>
  );
}
