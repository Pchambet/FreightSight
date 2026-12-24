"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { btnPrimary, btnSecondary, input } from "@/components/layout/AppShell";
import { createContainer } from "@/features/actions";

/** A box known by its number only, to be filled later: an arrival with its invoice starts from « Nouvel arrivage ». */
export default function NewContainerForm() {
  const t = useTranslations("containers.new");
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  if (!open) return <button type="button" onClick={() => setOpen(true)} className={btnSecondary}><Plus className="mr-1.5 h-4 w-4" aria-hidden />{t("open")}</button>;
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await createContainer(value.replace(/[\s-]/g, ""));
          if (!result.ok) return void toast.error(result.error);
          router.push(`/container/${result.data.id}`);
        });
      }}
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        autoFocus
        placeholder="MSCU1234567"
        aria-label={t("label")}
        pattern="[A-Za-z]{4}[ \-]?[0-9]{6}[ \-]?[0-9]"
        title={t("title")}
        required
        className={`${input} !w-44 uppercase`}
      />
      <button type="submit" disabled={pending} className={btnPrimary}>{t("submit")}</button>
    </form>
  );
}
