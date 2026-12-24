"use server";

import { env } from "@/lib/env";
import { MAX_UPLOAD_BYTES } from "@/lib/uploads";
import type { Preview, PreviewRequest, Reading } from "./model";

/** A code, never the server's sentence: the screen has the words, in the visitor's language. */
export type Answer<T> = { ok: true; data: T } | { ok: false; code: string };

/**
 * Open to anyone, on purpose: no session is read and none is sent, so there is no company these could
 * reach. The API keeps nothing of what it is given here (backend/app/api/v1/arrivals.py).
 */
async function ask<T>(path: "read" | "preview", body: BodyInit, contentType: string): Promise<Answer<T>> {
  try {
    const res = await fetch(`${env.API_URL}/api/v1/public/arrivals/${path}`, {
      method: "POST",
      headers: { "content-type": contentType },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    if (res.ok) return { ok: true, data: (await res.json()) as T };
    const problem = (await res.json().catch(() => null)) as { code?: string } | null;
    return { ok: false, code: problem?.code ?? "FAILED" };
  } catch {
    return { ok: false, code: "NETWORK_ERROR" };
  }
}

export async function readInvoice(form: FormData): Promise<Answer<Reading>> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, code: "UNSUPPORTED_DOCUMENT_TYPE" };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, code: "DOCUMENT_TOO_LARGE" };
  return ask<Reading>("read", await file.arrayBuffer(), "application/pdf");
}

export async function previewArrival(request: PreviewRequest): Promise<Answer<Preview>> {
  return ask<Preview>("preview", JSON.stringify(request), "application/json");
}
