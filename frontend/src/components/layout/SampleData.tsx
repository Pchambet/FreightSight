"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FlaskConical } from "lucide-react";
import { toast } from "sonner";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { deleteSampleData } from "@/features/actions";

/**
 * Sample data looks exactly like real data, which is the point of it and the danger of it: a figure
 * read on this screen may be an invented importer's. While a company holds sample data every page
 * says so, in the header, and offers the way out. A refusal lists what of the user's own leans on a sample record,
 * by its container or order number; nothing is deleted in that case.
 */
export default function SampleData() {
  const t = useTranslations("sample");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button ref={trigger} type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-md bg-violet-100 px-2.5 py-1.5 text-sm font-medium text-violet-900 hover:bg-violet-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
        <FlaskConical className="h-4 w-4 shrink-0" aria-hidden />
        <span className="max-md:sr-only">{t("region")}</span>
      </button>
      <ConfirmDialog
        open={open}
        title={t("confirmTitle")}
        body={t("confirmBody")}
        confirmLabel={pending ? t("deleting") : t("confirm")}
        cancelLabel={t("cancel")}
        pending={pending}
        returnFocusRef={trigger}
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            const r = await deleteSampleData();
            setOpen(false);
            if (!r.ok) {
              const why = r.blockers.map((b) => (t.has(`blocker.${b.code}`) ? t(`blocker.${b.code}`, { ref: b.field }) : t("blocker.other", { ref: b.field })));
              return void toast.error(why.length ? t("blockedTitle") : r.error, { description: why.join(" "), duration: 15_000 });
            }
            toast.success(t("deleted", { count: r.deleted }));
            router.refresh();
          })
        }
      />
    </>
  );
}
