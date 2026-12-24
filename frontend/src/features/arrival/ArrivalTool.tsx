"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { FileUp, Loader2, X } from "lucide-react";
import { onDarkButton, primaryButton, quietButton, textLink } from "@/features/marketing/styles";
import { MAX_UPLOAD_BYTES } from "@/lib/uploads";
import { previewArrival, readInvoice } from "./actions";
import Charges from "./Charges";
import example from "./example.json";
import answered from "./example-answer.json";
import Goods from "./Goods";
import { blankGood, byHand, emptyDraft, fromReading, isAmong, request, type Draft, type Invoice, type Preview, type Reading } from "./model";
import Result from "./Result";

/** The engine's own answers to the example, held to it by backend/tests/test_arrivals.py: nobody waits for them. */
const EXAMPLE = answered as unknown as { reading: Reading; preview: Preview };
/** Refusals after which the charges can still be typed from the paper: the file is a scan, or no PDF we can read. */
const TYPE_INSTEAD = new Set(["NO_TEXT_LAYER", "UNREADABLE_PDF", "TOO_MANY_PAGES"]);

/** The API's own limit for one arrival. */
const MAX_INVOICES = 10;

/** The example leaves with its invoice and its coefficient; articles the person has put in its place are theirs. */
function withoutExample(draft: Draft, usual: string): Draft {
  const untouched = JSON.stringify(draft.goods.map((g) => ({ ...g, key: "" }))) === JSON.stringify(example.goods.map((g) => ({ ...blankGood(g), key: "" })));
  return untouched ? emptyDraft(usual) : { ...draft, invoices: [], coefficient: draft.coefficient === example.coefficient ? usual : draft.coefficient };
}

type Props = {
  /** What the person can do with the result: keep it (public page) or record it (application). */
  end: (props: { draft: Draft; result: Preview | null }) => React.ReactNode;
  initial?: Draft;
  /** The company's own coefficient, when it has already said it. */
  usual?: string;
  title: React.ReactNode;
  /** True where nothing is kept: said beside the drop zone, and only there. */
  forgets?: boolean;
  /** An invoice to read at once, instead of waiting for one to be dropped. */
  open?: { url: string; name: string };
  children?: React.ReactNode;
};

/**
 * One screen from the forwarder's invoice to the margin of each article. Drop the file, say what was in
 * the box, read the answer beside it: no step to complete, nothing to configure, and the figure moves as
 * one types. The same component serves the visitor without an account and the customer.
 */
export default function ArrivalTool({ end, initial, usual = "", title, forgets = false, open, children }: Props) {
  const t = useTranslations("arrival");
  const [draft, setDraft] = useState<Draft>(() => initial ?? emptyDraft(usual));
  const [reading, setReading] = useState(false);
  const [failed, setProblem] = useState<string | null>(null);
  /** Files that are not in the figures, and why. Said until the next file or until it is closed: a new
   * calculation succeeding does not mean it is complete. */
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [fetched, setResult] = useState<Preview | null>(null);
  const [over, setOver] = useState(false);
  /** The example is on screen: what comes next is the person's own invoice, not keeping somebody else's. */
  const [sample, setSample] = useState(false);
  /** What the example asks: until one of its figures is changed, its answer is already here. */
  const [exampleAsked, setExampleAsked] = useState<string | null>(null);
  const answer = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const started = draft.invoices.length > 0;

  const words = useCallback((code: string) => (t.has(`problem.${code}` as never) ? t(`problem.${code}` as never) : t("problem.FAILED")), [t]);

  const read = useCallback(async (files: File[], among: Invoice[] = []): Promise<Invoice[]> => {
    setLeftOut([]);
    setReading(true);
    const found: Invoice[] = [];
    const say = (file: File, code: string) => setLeftOut((all) => [...all, t("problem.of", { name: file.name, problem: words(code) })]);
    const take = (file: File, invoice: Invoice) => (isAmong([...among, ...found], invoice) ? say(file, "ALREADY_THERE") : void found.push(invoice));
    for (const file of files) {
      if (among.length + found.length >= MAX_INVOICES) { say(file, "TOO_MANY_INVOICES"); continue; }
      if (file.size > MAX_UPLOAD_BYTES) { say(file, "DOCUMENT_TOO_LARGE"); continue; }
      const form = new FormData();
      form.append("file", file);
      const answer = await readInvoice(form).catch(() => ({ ok: false as const, code: "NETWORK_ERROR" }));
      if (!answer.ok) {
        say(file, answer.code);
        // The file is kept beside the typed charges: once recorded, the document is with its costs.
        if (TYPE_INSTEAD.has(answer.code)) take(file, byHand(file));
      } else if (answer.data.credit_note) say(file, "CREDIT_NOTE");
      else if (!answer.data.charges.length) { say(file, "NO_CHARGE"); take(file, byHand(file)); }
      else take(file, fromReading(answer.data, file));
    }
    setReading(false);
    return found;
  }, [t, words]);

  const add = async (files: FileList | File[] | null) => {
    if (!files?.length || reading) return;
    // Copied first: emptying the field, so that the same file can be chosen again, empties its list too.
    const found = await read([...files], sample ? [] : draft.invoices);
    if (input.current) input.current.value = "";
    if (!found.length) return;
    // One's own invoice takes the example's place: the two together would be nobody's margin.
    setDraft((d) => { const from = sample ? withoutExample(d, usual) : d; return { ...from, invoices: [...from.invoices, ...found] }; });
    setSample(false);
  };

  const readFrom = useCallback(async (url: string, name: string): Promise<Invoice[]> => {
    const pdf = await fetch(url).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
    if (pdf) return read([new File([pdf], name, { type: "application/pdf" })]);
    setProblem(words("NETWORK_ERROR"));
    return [];
  }, [read, words]);

  const opened = useRef(false);
  useEffect(() => {
    if (!open || opened.current) return;
    opened.current = true;
    void readFrom(open.url, open.name).then((found) => setDraft((d) => ({ ...d, invoices: [...d.invoices, ...found] })));
  }, [open, readFrom]);

  const asking = (d: Draft) => {
    const asked = request(d, (n) => t("goods.unnamed", { n }));
    return asked ? JSON.stringify(asked) : null;
  };
  // The answer follows what is typed. A late reply never replaces a newer one, and the last figures stay
  // on screen while the next are on their way.
  const wanted = asking(draft);
  const known = wanted !== null && wanted === exampleAsked;
  const result = known ? EXAMPLE.preview : fetched;
  const problem = known ? null : failed;
  useEffect(() => {
    if (!wanted || known) return;
    let current = true;
    const timer = setTimeout(async () => {
      const answer = await previewArrival(JSON.parse(wanted)).catch(() => ({ ok: false as const, code: "NETWORK_ERROR" }));
      if (!current) return;
      if (answer.ok) { setResult(answer.data); setProblem(null); }
      else { setResult(null); setProblem(words(answer.code)); }
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [wanted, known, words]);

  const showExample = () => {
    const shown: Draft = { invoices: [fromReading(EXAMPLE.reading, null)], goods: example.goods.map((g) => blankGood(g)), currency: "EUR", coefficient: example.coefficient };
    setProblem(null);
    setLeftOut([]);
    setSample(true);
    setDraft(shown);
    setResult(EXAMPLE.preview);
    setExampleAsked(asking(shown));
  };
  const restart = () => {
    setSample(false);
    setResult(null);
    setProblem(null);
    setLeftOut([]);
    setDraft(emptyDraft(usual));
  };
  // On a phone the answer sits under everything that explains it: the example is there to show the answer.
  const shown = sample && result !== null;
  useEffect(() => {
    if (shown && window.matchMedia("(max-width: 1023px)").matches) answer.current?.scrollIntoView({ block: "start" });
  }, [shown]);

  const drop = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); },
  };
  // Out of sight for everyone: the visible button opens it, and two buttons of one name would be read aloud.
  const picker = <input ref={input} type="file" accept="application/pdf" multiple hidden onChange={(e) => void add(e.target.files)} />;
  const alert = problem || leftOut.length ? (
    <div className="space-y-2">
      {problem ? <p role="alert" className="bg-amber-100 px-4 py-3 text-base text-amber-950">{problem}</p> : null}
      {leftOut.length ? (
        <div role="alert" className="flex items-start justify-between gap-4 bg-amber-100 px-4 py-3 text-base text-amber-950">
          <ul className="min-w-0 space-y-1 [overflow-wrap:anywhere]">{leftOut.map((line, i) => <li key={i}>{line}</li>)}</ul>
          <button type="button" onClick={() => setLeftOut([])} className="-m-1 p-1 hover:text-amber-700"><X className="h-5 w-5" aria-hidden /><span className="sr-only">{t("problem.close")}</span></button>
        </div>
      ) : null}
    </div>
  ) : null;

  if (!started) {
    return (
      <div className="space-y-6">
        {title}
        <div {...drop} className={`flex min-h-[22rem] flex-col items-center justify-center gap-6 px-6 py-14 text-center transition-colors ${over ? "bg-blue-200" : "bg-blue-100"}`}>
          {picker}
          {reading ? (
            <p role="status" className="flex items-center gap-3 text-xl"><Loader2 className="h-6 w-6 animate-spin" aria-hidden />{t("drop.reading")}</p>
          ) : (
            <>
              <p className="font-display text-2xl leading-tight text-balance sm:text-4xl">{t("drop.title")}</p>
              <div className="flex flex-wrap justify-center gap-3">
                <button type="button" onClick={() => input.current?.click()} className={primaryButton}><FileUp className="mr-2 h-5 w-5" aria-hidden />{t("drop.choose")}</button>
                <button type="button" onClick={showExample} className={`${quietButton} bg-white hover:bg-slate-100`}>{t("drop.example")}</button>
              </div>
              {forgets ? <p className="text-base text-slate-700">{t("drop.private")}</p> : null}
            </>
          )}
        </div>
        {alert}
        <button type="button" disabled={reading} onClick={() => setDraft((d) => ({ ...d, invoices: [byHand()] }))} className={`${textLink} text-lg`}>{t("drop.manual")}</button>
        {children}
      </div>
    );
  }

  return (
    <div className="space-y-6" {...drop}>
      {title}
      {alert}
      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-10 lg:col-span-7">
          <section aria-labelledby="arrival-charges">
            <h2 id="arrival-charges" className="font-display text-2xl">{t("charges.title")}</h2>
            <div className="mt-4 space-y-6">
              {draft.invoices.map((invoice) => (
                <Charges
                  key={invoice.key}
                  invoice={invoice}
                  onChange={(next) => setDraft((d) => ({ ...d, invoices: d.invoices.map((i) => (i.key === next.key ? next : i)) }))}
                  onRemove={() => {
                    // Only with the last one: taking away an invoice that was in no figure asks for no new calculation.
                    if (draft.invoices.length === 1) setResult(null);
                    setSample(false);
                    setDraft((d) => (sample ? withoutExample(d, usual) : { ...d, invoices: d.invoices.filter((i) => i.key !== invoice.key) }));
                  }}
                />
              ))}
            </div>
            {picker}
            <button type="button" disabled={reading} onClick={() => input.current?.click()} className={`${quietButton} mt-4`}>
              {reading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> : null}{reading ? t("drop.reading") : t("drop.another")}
            </button>
          </section>
          <Goods draft={draft} onChange={(change) => setDraft((d) => ({ ...d, ...change }))} />
        </div>
        <div ref={answer} className="min-w-0 scroll-mt-20 lg:sticky lg:top-20 lg:col-span-5">
          <Result result={wanted ? result : null} coefficient={draft.coefficient} onCoefficient={(coefficient) => setDraft((d) => ({ ...d, coefficient }))}>
            {sample ? <button type="button" onClick={restart} className={onDarkButton}>{t("drop.mine")}</button> : end({ draft, result: wanted ? result : null })}
          </Result>
        </div>
      </div>
    </div>
  );
}
