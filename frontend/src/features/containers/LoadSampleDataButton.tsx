"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { btnSecondary } from "@/components/layout/AppShell";
import { loadSampleData } from "@/features/actions";

/** Six months of arrivals in an empty company: what the margins and the curves need to say anything. */
export default function LoadSampleDataButton() {
  const t = useTranslations("containers.sample");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <button
      type="button"
      disabled={pending}
      className={btnSecondary}
      onClick={() =>
        startTransition(async () => {
          const result = await loadSampleData("history");
          if (!result.ok) return void toast.error(result.error);
          toast.success(t("loaded"));
          router.refresh();
        })
      }
    >
      <Sparkles className="w-4 h-4 mr-1.5" />
      {pending ? t("loading") : t("load")}
    </button>
  );
}
