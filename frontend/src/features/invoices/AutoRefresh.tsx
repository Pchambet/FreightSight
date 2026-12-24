"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Every few seconds at first, then less and less often: a reader that is down is not asked for ever. */
const delay = (asked: number) => Math.min(2000 * 1.15 ** asked, 60_000);

/**
 * While invoices are being read, ask which still are, and render the page again once that has changed.
 * `reading` is their ids: refreshing on a clock fetched every page of the menu again each time.
 */
export default function AutoRefresh({ reading }: { reading: string }) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let asked = 0;
    const ask = async () => {
      const res = document.hidden ? null : await fetch("/api/invoices/reading").catch(() => null);
      const still: string[] | null = res?.ok ? await res.json().catch(() => null) : null;
      if (still && reading.split(",").some((id) => !still.includes(id))) return router.refresh();
      timer = setTimeout(ask, delay(asked++));
    };
    timer = setTimeout(ask, delay(asked++));
    return () => clearTimeout(timer);
  }, [reading, router]);
  return null;
}
