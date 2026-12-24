"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { previewAgain } from "@/features/actions";

/**
 * Takes up a file that waits. It is previewed again on the way: what it would do depends on the files
 * that went in since it was dropped — costs refused for an unknown container, before the tracking did.
 */
export default function ContinueImport({ id, file }: { id: string; file: string }) {
  const t = useTranslations("imports");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          // Whatever becomes of the preview, the file's own screen says where it stands.
          await previewAgain(id).catch(() => null);
          router.push(`/imports/new?job=${id}`);
        })
      }
      className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-60"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {t("continue")}<span className="sr-only"> {file}</span>
    </button>
  );
}
