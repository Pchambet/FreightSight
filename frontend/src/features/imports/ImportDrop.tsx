"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FileUp, Loader2 } from "lucide-react";
import FileTooLarge from "@/components/shared/FileTooLarge";
import { dropImport } from "@/features/actions";
import { MAX_UPLOAD_BYTES } from "@/lib/uploads";

/** What the API reads. A `.txt` is the French accounts' standard export: a table all the same. */
const TABLE = /\.(csv|xlsx|txt)$/i;

type Refusal = { file: File; error: string; existingId?: string; tooLarge?: boolean };

/**
 * One place for every file: what it is, the API reads from its columns. A file dropped alone opens on
 * its own screen at once; several are read one after the other and wait in the list below, in the
 * order they build on each other. A file refused says why here, and by name when it was not alone.
 */
export default function ImportDrop() {
  const t = useTranslations("imports.drop");
  const router = useRouter();
  const [reading, setReading] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [refusals, setRefusals] = useState<Refusal[]>([]);
  const [alone, setAlone] = useState(true);

  const send = async (files: File[]) => {
    if (!files.length || reading !== null) return;
    const single = files.length === 1;
    const refused: Refusal[] = [];
    setAlone(single);
    setRefusals([]);
    for (const file of files) {
      if (!TABLE.test(file.name)) {
        refused.push({ file, error: t("notATable") });
        continue;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        refused.push({ file, error: "", tooLarge: true });
        continue;
      }
      setReading(file.name);
      const fd = new FormData();
      fd.append("file", file);
      // Refused before the action runs (connection dropped, a body over a limit): it rejects.
      const result = await dropImport(fd, single).catch(() => null);
      if (result?.ok) {
        // Still « reading » until its screen is there: the zone takes no other file on the way out.
        if (single) return router.push(`/imports/new?job=${result.id}`);
      } else {
        refused.push({ file, error: result?.error ?? t("failed"), existingId: result?.existingId });
      }
    }
    setReading(null);
    setRefusals(refused);
    router.refresh();
  };

  const label = reading === null ? t("label") : t("reading", { file: reading });
  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (reading === null) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void send([...e.dataTransfer.files]);
        }}
        className={`flex items-center justify-center gap-3 rounded-xl px-6 py-8 text-lg font-medium text-slate-900 transition-colors focus-within:ring-2 focus-within:ring-blue-600 ${over ? "bg-blue-200" : "bg-blue-100"} ${reading === null ? "cursor-pointer hover:bg-blue-200/70" : ""}`}
      >
        {reading === null ? <FileUp className="h-5 w-5 shrink-0 text-blue-700" aria-hidden /> : <Loader2 className="h-5 w-5 shrink-0 animate-spin text-blue-700" aria-hidden />}
        <span className="min-w-0 wrap-anywhere">{label}</span>
        <input
          type="file"
          multiple
          accept=".csv,.xlsx,.txt,text/csv"
          className="sr-only"
          disabled={reading !== null}
          aria-describedby={refusals.length ? "import-refused" : undefined}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            // The same file can be dropped again after a correction: the field forgets it.
            e.target.value = "";
            void send(files);
          }}
        />
      </label>
      {/* Present before anything happens, so a screen reader hears which file is being read. */}
      <p role="status" className="sr-only">{reading === null ? "" : label}</p>
      {refusals.length ? (
        <ul id="import-refused" className="space-y-2 text-base text-red-700">
          {refusals.map((r, i) => (
            <li key={i}>
              {alone ? null : <span className="font-medium wrap-anywhere">{r.file.name}</span>}
              {r.tooLarge ? (
                <FileTooLarge id={`import-refused-${i}`} file={r.file} kind="import" />
              ) : (
                <p role="alert">
                  {r.existingId ? t("alreadyImported") : r.error}{" "}
                  {/* A plain anchor: the row is on this page, and only a native jump lights it up (`target:`). */}
                  {r.existingId ? <a href={`#import-${r.existingId}`} className="font-medium text-blue-700 underline underline-offset-2 hover:no-underline">{t("openExisting")}</a> : null}
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
