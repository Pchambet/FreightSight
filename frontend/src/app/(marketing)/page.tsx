import type { Metadata } from "next";
import Link from "next/link";
import { demoAudit, tour } from "@/features/demo/story";
import { eur, percent, ratio } from "@/features/demo/format";
import LandedCostCalculator, { type Preset } from "@/features/marketing/LandedCostCalculator";
import Photo, { PhotoCredits } from "@/features/marketing/Photo";
import { frame, onDarkButton, primaryButton, sectionTitle, textLink } from "@/features/marketing/styles";
import { site } from "@/lib/site";
import fr from "../../../messages/fr.json";

const title = "FreightSight · Le vrai prix de revient de vos articles importés";
const description =
  "FreightSight lit les factures de votre transitaire et répartit le bateau, le port, la douane et le camion sur chaque article importé. Vous connaissez son vrai prix de revient, et votre vraie marge.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: site.url },
  openGraph: { title, description, url: site.url, siteName: site.name, locale: "fr_FR", type: "website" },
  twitter: { card: "summary_large_image" },
};

const { chairs, tables } = tour.boxes;

/** A container of the demo as someone would type it, commas included. */
function preset(name: string, box: typeof chairs): Preset {
  const { OCEAN_FREIGHT, THC, CUSTOMS_BROKERAGE, DRAYAGE } = box.fees_by_type;
  const typed = (n: string | number) => String(Number(n)).replace(".", ",");
  return {
    name,
    values: {
      price: typed(box.unit_price),
      pieces: typed(box.quantity),
      freight: typed(OCEAN_FREIGHT),
      otherFees: typed(Number(THC) + Number(CUSTOMS_BROKERAGE) + Number(DRAYAGE)),
      dutyPct: typed(box.duty_rate_pct),
      coefficient: ratio(tour.assumed_coefficient),
    },
  };
}

const ARTICLES = demoAudit.margins.map((m) => {
  const sale = Number(m.sale_price);
  return {
    name: m.description,
    sale,
    planned: ((sale - Number(m.unit_fob) * Number(tour.assumed_coefficient)) / sale) * 100,
    real: Number(m.margin_real_pct),
  };
});
// The widest bar of the chart, a little above the best margin.
const MARGIN_SCALE = 70;

const costType = fr.domain.costType as Record<string, string>;
const [parasol, cushion] = tour.invoice.units;
const [duplicate, outlier] = tour.findings;

const PLANS = [
  { name: "Starter", price: "299 €", volume: "10 conteneurs", tone: "bg-slate-200 text-slate-900", height: "lg:min-h-[17rem]", items: ["Import de vos commandes, CSV ou Excel", "Lecture des factures de transitaire", "Prix de revient et marge par article"] },
  { name: "Growth", price: "499 €", volume: "40 conteneurs", tone: "bg-blue-600 text-white", height: "lg:min-h-[21rem]", items: ["Tout Starter", "Connecteur Odoo", "Coût estimé au départ, recalé à la facture"] },
  { name: "Scale", price: "999 €", volume: "150 conteneurs", tone: "bg-navy-900 text-white", height: "lg:min-h-[25rem]", items: ["Tout Growth", "Support prioritaire", "Mise en route accompagnée"] },
];

const QUESTIONS: [string, React.ReactNode][] = [
  ["Faut-il changer de logiciel ?", <>Non. Vous importez vos commandes depuis Sage, EBP, Odoo ou Excel, et vous exportez les résultats en CSV. Avec Odoo, un connecteur lit vos commandes et y écrit un brouillon de coût de revient. Il lui faut l&apos;accès API d&apos;Odoo, que l&apos;offre Standard ne donne pas&nbsp;: dans ce cas, l&apos;import de fichier prend le relais.</>],
  ["Comment les frais sont-ils répartis ?", <>Au volume, au poids, à la valeur, à la quantité ou à la main&nbsp;: vous choisissez, et vous voyez ce que chaque méthode change avant de valider. Les droits de douane sont calculés sur la valeur en douane, transport compris. Les factures en dollars sont converties au taux de la Banque centrale européenne du jour de la facture.</>],
  ["Et la TVA à l'import ?", <>Elle est suivie pour votre trésorerie, et jamais comptée dans le prix de revient.</>],
  ["Que se passe-t-il s'il manque une information ?", <>Rien n&apos;est deviné. Si un poids ou un taux de droits manque, le montant reste affiché comme non réparti, avec la ligne à compléter.</>],
  ["Une IA lit-elle mes factures ?", <>Non. La lecture suit des règles, et aucun coût n&apos;est enregistré sans votre validation. Il faut le PDF envoyé par le transitaire&nbsp;: une facture scannée se saisit à la main.</>],
  ["Où vont mes données ?", <>Elles sont hébergées à {site.hostingRegion}, séparées de celles des autres sociétés jusque dans la base, et n&apos;entraînent aucun modèle. Tout est détaillé sur la <Link href="/securite" className={textLink}>page sécurité</Link>.</>],
  ["Qu'est-ce qui n'est pas encore en service ?", <>Le suivi automatique des conteneurs et les alertes par e-mail avant les surestaries. Ils sont construits et s&apos;activent à l&apos;ouverture de votre pilote. En attendant, les dates se saisissent à la main.</>],
];

// No session check here: the public pages run outside the Clerk middleware so that a visitor with no
// cookie — a search engine, a link preview — gets the page itself (see proxy.ts). Someone signed in
// finds "Ouvrir l'application" in the header instead of being redirected.
export default function LandingPage() {
  return (
    <main>
      <section className={`${frame} grid gap-x-10 gap-y-6 pb-10 pt-10 lg:grid-cols-12 lg:items-end`}>
        <h1 className="font-display text-[clamp(2rem,10vw,6rem)] leading-[0.98] lg:col-span-8">Votre vrai<br />prix de revient</h1>
        <div className="lg:col-span-4">
          <p className="text-lg leading-snug text-slate-800 sm:text-xl">FreightSight lit les factures de votre transitaire et répartit chaque frais sur vos articles importés, conteneur par conteneur.</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/demo" className={primaryButton}>Voir la démo</Link>
            <a href={site.quickCheckUrl} className={textLink}>Envoyer une facture</a>
          </div>
        </div>
      </section>

      <section id="calcul" className="scroll-mt-16 bg-blue-600 py-10 text-white">
        <div className={frame}>
          <LandedCostCalculator presets={[preset("Une chaise", chairs), preset("Une table en teck", tables)]} />
        </div>
      </section>

      <section>
        <div className="relative h-[52vw] max-h-[38rem] min-h-64 overflow-hidden"><Photo name="ship" sizes="100vw" /></div>
        <div className={`${frame} grid gap-x-10 gap-y-6 pt-12 lg:grid-cols-12 lg:pt-16`}>
          <h2 className={`${sectionTitle} scroll-rise lg:col-span-7`}>Le bateau facture la place, pas le prix</h2>
          <div className="scroll-rise space-y-4 text-lg leading-relaxed text-slate-800 lg:col-span-5">
            <p>Un conteneur de chaises et un conteneur de tables prennent la même place à bord. Les faire venir coûte un prix proche&nbsp;: {eur(chairs.fees)} et {eur(tables.fees)}.</p>
            <p>Mais le conteneur de chaises vaut trois fois moins. Ses frais pèsent donc bien plus lourd, et un coefficient unique ne le voit pas.</p>
          </div>
        </div>
      </section>

      <section id="marges" className={`${frame} scroll-mt-16 pt-28 lg:pt-40`}>
        <h2 className={`${sectionTitle} scroll-rise`}>Un seul coefficient, cinq erreurs</h2>
        <div className="mt-8 grid gap-10 lg:mt-12 lg:grid-cols-12">
          <div className="scroll-rise text-lg leading-relaxed text-slate-800 lg:col-span-4">
            <p>Une société fictive multiplie tous ses prix d&apos;achat par {ratio(tour.assumed_coefficient)}. Voici sa marge article par article, une fois les factures d&apos;un trimestre réparties.</p>
            <p className="mt-6 font-display text-5xl leading-none text-slate-900 figure-proportional sm:text-6xl">{eur(demoAudit.headline.gap_vs_assumed!)}</p>
            <p className="mt-2">de frais que ses prix de vente n&apos;avaient pas prévus, sur huit conteneurs.</p>
          </div>
          <div className="lg:col-span-8">
            <ul className="space-y-5">
              {ARTICLES.map((a) => (
                <li key={a.name}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6">
                    <span className="text-lg font-medium">{a.name}, {eur(a.sale, a.sale % 1 ? 2 : 0)}</span>
                    <span className="text-base text-slate-700">prévue {percent(a.planned)}, réelle <strong className="text-xl font-semibold text-slate-900">{percent(a.real)}</strong></span>
                  </div>
                  <div className="mt-1.5 flex h-9 bg-slate-100" aria-hidden>
                    <div className="scroll-grow flex" style={{ width: `${(a.planned / MARGIN_SCALE) * 100}%` }}>
                      <div className="bg-blue-600" style={{ width: `${(a.real / a.planned) * 100}%` }} />
                      <div className="flex-1 bg-viz-rise" />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-base text-slate-700">
              <span className="flex items-center gap-2"><span className="h-3 w-3 bg-blue-600" aria-hidden />Marge réelle</span>
              <span className="flex items-center gap-2"><span className="h-3 w-3 bg-viz-rise" aria-hidden />Marge prévue qui n&apos;existe pas</span>
            </p>
          </div>
        </div>
      </section>

      <section id="methode" className="scroll-mt-16 pt-28 lg:pt-40">
        <h2 className={`${sectionTitle} ${frame} scroll-rise`}>De la facture au prix de revient</h2>
        <ol className="mt-8 grid lg:mt-12 lg:grid-cols-3">
          <li className="bg-slate-200 px-5 py-10 sm:px-8 lg:min-h-[34rem] lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))]">
            <p className="text-xl font-medium leading-snug sm:text-2xl">Vous déposez le PDF de votre transitaire.</p>
            <div data-ui className="scroll-rise mt-8 bg-white p-5 text-base">
              <div className="font-semibold">{tour.invoice.vendor}</div>
              <div className="text-slate-600">Facture {tour.invoice.number}</div>
              <ul className="mt-5 space-y-2">
                {tour.invoice.lines.map((l) => <li key={l.description} className="flex justify-between gap-4"><span className="text-sm uppercase leading-6">{l.description}</span><span className="whitespace-nowrap">{eur(l.amount, 2)}</span></li>)}
              </ul>
              <div className="mt-5 flex justify-between gap-4 font-semibold"><span>Total HT</span><span>{eur(tour.invoice.total, 2)}</span></div>
            </div>
          </li>
          <li className="bg-blue-100 px-5 py-10 sm:px-8 lg:min-h-[34rem]">
            <p className="text-xl font-medium leading-snug sm:text-2xl">Chaque ligne est reconnue, et vous validez.</p>
            <div data-ui className="scroll-rise mt-8 bg-white p-5 text-base">
              <div className="font-semibold">Conteneur {tour.invoice.container_number}</div>
              <ul className="mt-5 space-y-3">
                {tour.invoice.lines.map((l) => (
                  <li key={l.cost_type} className="flex items-center justify-between gap-4">
                    <span className="rounded-sm bg-blue-100 px-2 py-0.5 text-blue-900">{costType[l.cost_type]}</span>
                    <span className="whitespace-nowrap">{eur(l.amount, 2)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 font-medium text-emerald-800">La somme des lignes est égale au total.</p>
            </div>
          </li>
          <li className="bg-navy-900 px-5 py-10 text-white sm:px-8 lg:min-h-[34rem] lg:pr-[max(2rem,calc((100vw-84rem)/2+2rem))]">
            <p className="text-xl font-medium leading-snug sm:text-2xl">Chaque article porte sa part des frais.</p>
            <div className="mt-8 space-y-8">
              {[parasol, cushion].map((u) => (
                <div key={u.description} className="scroll-rise">
                  <p className="font-display text-5xl leading-tight figure-proportional sm:text-6xl">{eur(u.unit_landed, 2)}</p>
                  <p className="text-lg font-medium">{u.description}</p>
                  <p className="text-base text-slate-200">{eur(u.unit_fob, 2)} d&apos;achat et {eur(Number(u.unit_landed) - Number(u.unit_fob), 2)} de frais</p>
                </div>
              ))}
            </div>
          </li>
        </ol>
      </section>

      <section id="controle" className={`${frame} scroll-mt-16 grid gap-x-10 gap-y-8 pt-28 lg:grid-cols-12 lg:pt-40`}>
        <div className="relative min-h-72 overflow-hidden lg:order-2 lg:col-span-5"><Photo name="cranes" sizes="(min-width: 1024px) 40vw, 100vw" className="object-left" /></div>
        <div className="lg:col-span-7">
          <h2 className={`${sectionTitle} scroll-rise`}>Ce que la relecture trouve</h2>
          <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-slate-800">Toutes les factures sont comparées entre elles. Sur le même trimestre d&apos;exemple, trois montants sont à regarder.</p>
          <dl className="mt-8 space-y-7">
            {[
              [eur(duplicate.amount), <>La manutention du port est facturée deux fois pour le même conteneur. À réclamer.</>],
              [eur(outlier.amount), <>Un camion coûte {eur(outlier.params.amount!)}, quand les autres coûtent {eur(outlier.params.median!)} sur le même trajet. À vérifier.</>],
              [eur(tour.demurrage.paid), <>Un conteneur est resté {tour.demurrage.days_over} jours de trop au port. <Link href="/surestaries" className={textLink}>Calculer vos surestaries</Link></>],
            ].map(([amount, text], i) => (
              <div key={i} className="scroll-rise grid items-center gap-x-8 gap-y-1 sm:grid-cols-[12rem_1fr]">
                <dt className="font-display text-5xl leading-none figure-proportional sm:text-6xl">{amount}</dt>
                <dd className="text-lg leading-snug text-slate-800">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="tarifs" className={`${frame} scroll-mt-16 pt-28 lg:pt-40`}>
        <div className="grid gap-x-10 gap-y-5 lg:grid-cols-12 lg:items-end">
          <h2 className={`${sectionTitle} scroll-rise lg:col-span-7`}>Huit semaines gratuites</h2>
          <p className="text-lg leading-relaxed text-slate-800 lg:col-span-5">Pour les cinq premières entreprises, sur leurs vrais dossiers, puis moitié prix pendant douze mois. <Link href="/design-partner" className={textLink}>Ce que contient le pilote</Link></p>
        </div>
        <div className="mt-10 grid gap-2 lg:grid-cols-3 lg:items-end">
          {PLANS.map((p) => (
            <div key={p.name} className={`scroll-rise flex flex-col p-6 sm:p-7 ${p.tone} ${p.height}`}>
              <h3 className="text-xl font-semibold">{p.name}</h3>
              <p className="mt-3 font-display text-5xl leading-none figure-proportional sm:text-6xl">{p.price}</p>
              <p className="mt-2 text-lg">par mois, jusqu&apos;à {p.volume}</p>
              <ul className="mt-6 space-y-1.5 text-base lg:mt-auto lg:pt-6">{p.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ))}
        </div>
        <p className="mt-4 text-base text-slate-700">Tarifs indicatifs hors taxes, figés avec les premiers clients. Au-delà du volume, 8 à 12 € par conteneur.</p>
      </section>

      <section className={`${frame} pt-28 lg:pt-40`}>
        <div className="grid bg-slate-100 lg:grid-cols-2">
          <div className="p-6 sm:p-10 lg:p-14">
            <h2 className={sectionTitle}>Qui construit FreightSight</h2>
            <div className="mt-6 space-y-4 text-lg leading-relaxed text-slate-800">
              <p>Je m&apos;appelle Pierre Chambet. Je suis ingénieur, et je construis FreightSight seul. Je ne viens pas du transport&nbsp;: je suis parti d&apos;une idée simple, une PME devrait savoir ce que lui coûte vraiment chaque article qu&apos;elle importe.</p>
              <p>C&apos;est pour cela que je cherche des importateurs prêts à me montrer de vrais dossiers, et à me dire franchement ce qui est juste et ce qui ne l&apos;est pas.</p>
            </div>
            <a href={site.bookingUrl} className={`${textLink} mt-6 inline-block text-lg`}>Me parler 20 minutes</a>
          </div>
          {/* Taller than its frame: the ship and its owner's name stay below the edge. */}
          <div className="relative min-h-72 overflow-hidden"><div className="absolute inset-x-0 top-0 h-[134%]"><Photo name="unloading" sizes="(min-width: 1024px) 66vw, 134vw" /></div></div>
        </div>
      </section>

      <section id="questions" className={`${frame} scroll-mt-16 grid gap-x-10 gap-y-8 py-28 lg:grid-cols-12 lg:py-40`}>
        <h2 className={`${sectionTitle} self-start lg:sticky lg:top-24 lg:col-span-4`}>Vos questions</h2>
        <div className="space-y-2 lg:col-span-8">
          {QUESTIONS.map(([question, answer], i) => (
            <details key={question} name="questions" open={i === 0} className="group bg-slate-100 open:bg-blue-100">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 px-5 py-5 text-lg font-medium transition-colors hover:bg-slate-200 group-open:hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600 sm:px-6 sm:text-xl [&::-webkit-details-marker]:hidden">
                {question}
                <span className="relative h-4 w-4 shrink-0" aria-hidden>
                  <span className="absolute inset-x-0 top-[6.5px] h-[3px] bg-current" />
                  <span className="absolute inset-x-0 top-[6.5px] h-[3px] rotate-90 bg-current transition-transform group-open:rotate-0" />
                </span>
              </summary>
              <div className="max-w-[66ch] px-5 pb-6 text-base leading-relaxed text-slate-800 sm:px-6 sm:text-lg">{answer}</div>
            </details>
          ))}
        </div>
      </section>

      <section className="bg-navy-900 text-white">
        <div className="relative h-[40vw] max-h-[30rem] min-h-52 overflow-hidden"><Photo name="wake" sizes="100vw" className="object-[50%_40%]" /></div>
        <div className={`${frame} grid gap-x-10 gap-y-6 py-14 lg:grid-cols-12 lg:py-20`}>
          <h2 className={`${sectionTitle} scroll-rise lg:col-span-6`}>Une facture suffit pour commencer</h2>
          <div className="lg:col-span-6">
            <p className="text-lg leading-relaxed text-slate-100 sm:text-xl">Envoyez une facture de transitaire et la commande qui va avec, en PDF. Vous recevez le vrai prix de revient de chaque article avant la fin du jour ouvré suivant. C&apos;est gratuit, et vos fichiers sont supprimés sept jours après.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={site.quickCheckUrl} className={onDarkButton}>Envoyer une facture</a>
              <a href={site.bookingUrl} className={`${primaryButton} focus-visible:outline-white`}>Réserver 20 minutes</a>
            </div>
          </div>
          <div className="lg:col-span-12 lg:pt-8"><PhotoCredits /></div>
        </div>
      </section>
    </main>
  );
}
