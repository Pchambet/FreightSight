"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { api, problemMessage, type Problem } from "@/lib/api/client";
import { protectAction } from "@/lib/auth";

export type Recorded = { ok: true; containerId: string } | { ok: false; error: string; existingId?: string };

/** Writes the arrival someone calculated: `payload` is the API's ArrivalCreate, as JSON. */
export async function recordArrival(form: FormData): Promise<Recorded> {
  await protectAction();
  const payload = form.get("payload");
  const t = await getTranslations("arrival");
  if (typeof payload !== "string") return { ok: false, error: t("result.failed") };
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  const { data, error } = await api.POST("/api/v1/arrivals", {
    body: { payload },
    bodySerializer: () => {
      const body = new FormData();
      body.append("payload", payload);
      for (const file of files) body.append("files", file, file.name);
      return body;
    },
  });
  if (error || !data) {
    const problem = error as (Problem & { existing_id?: string }) | undefined;
    return { ok: false, error: await problemMessage(error, t("result.failed")), existingId: problem?.code === "CONTAINER_EXISTS" ? problem.existing_id : undefined };
  }
  revalidatePath("/", "layout");
  return { ok: true, containerId: data.container_id };
}
