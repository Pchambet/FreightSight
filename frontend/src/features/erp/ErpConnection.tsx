"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { btnPrimary, btnSecondary, input, label } from "@/components/layout/AppShell";
import { connectErp, disconnectErp, syncErp } from "@/features/actions";
import type { ErpConnection as Conn, ErpSyncRun } from "@/lib/api/client";
import { dateTimeShort } from "@/lib/format";

export default function ErpConnection({ connection, runs }: { connection: Conn | null; runs: ErpSyncRun[] }) {
  const t = useTranslations("erp");
  const locale = useLocale();
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();

  const connect = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    start(async () => {
      const r = await connectErp({ url: String(f.get("url") ?? ""), database: String(f.get("database") ?? ""), login: String(f.get("login") ?? ""), api_key: String(f.get("api_key") ?? "") });
      if (!r.ok) return void toast.error(r.error);
      toast.success(t("connected"));
      formRef.current?.reset();
      router.refresh();
    });
  };
  const sync = (full = false) =>
    start(async () => {
      const r = await syncErp(full);
      if (!r.ok) return void toast.error(r.error);
      if (r.data.status === "FAILED") toast.error(r.data.error ? `${t("syncFailed")} · ${t("lastErrorGeneric")}` : t("syncFailed"));
      else toast.success(t("synced", { orders: r.data.orders, lines: r.data.lines }));
      router.refresh();
    });
  const disconnect = () =>
    start(async () => {
      const r = await disconnectErp();
      if (!r.ok) return void toast.error(r.error);
      toast.success(t("disconnected"));
      router.refresh();
    });

  if (!connection)
    return (
      <form ref={formRef} onSubmit={connect} className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className={label} htmlFor="erp-url">{t("url")}</label><input id="erp-url" name="url" type="url" required placeholder="https://mycompany.odoo.com" className={input} /></div>
        <div><label className={label} htmlFor="erp-db">{t("database")}</label><input id="erp-db" name="database" required className={input} /></div>
        <div><label className={label} htmlFor="erp-login">{t("login")}</label><input id="erp-login" name="login" required autoComplete="off" className={input} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="erp-key">{t("apiKey")}</label><input id="erp-key" name="api_key" type="password" required autoComplete="new-password" className={input} /><p className="mt-1 text-sm text-slate-600">{t("apiKeyHint")}</p></div>
        <button type="submit" disabled={pending} className={`${btnPrimary} justify-self-start`}>{pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}{t("connect")}</button>
      </form>
    );
  return (
    <div className="space-y-4 text-base">
      <p className="font-medium">{t("connectedDetail", { kind: connection.kind === "ODOO" ? "Odoo" : connection.kind, version: connection.server_version ?? "", company: connection.company ?? "" })}</p>
      {/* connection.last_error is a raw, uncoded backend string (now readable prose, but still
          English on record) — shown as a generic sentence until the API gives the failure a code. */}
      <p className="text-slate-600">{connection.last_sync_at ? t("lastSync", { date: dateTimeShort(connection.last_sync_at, locale) }) : t("neverSynced")}</p>
      {connection.last_error ? <p className="text-red-700">{t("lastErrorGeneric")}</p> : null}
      {connection.consecutive_failures > 0 ? <p className="rounded-md bg-amber-100 px-4 py-3 text-amber-950">{t("unreachable", { count: connection.consecutive_failures })}{connection.retry_after ? ` ${t("retryAfter", { date: dateTimeShort(connection.retry_after, locale) })}` : ""}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => sync(false)} disabled={pending} className={btnPrimary}>{pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}{pending ? t("syncing") : t("sync")}</button>
        <button type="button" onClick={() => sync(true)} disabled={pending} title={t("fullSyncHint")} className={btnSecondary}>{t("fullSync")}</button>
        <button type="button" onClick={disconnect} disabled={pending} className="text-slate-600 hover:underline">{t("disconnect")}</button>
      </div>
      {runs.length ? (
        <ul className="divide-y divide-slate-100 border-t border-slate-200">
          {runs.map((r) => (
            <li key={r.id} className="flex flex-wrap items-baseline gap-x-6 py-2.5 tabular-nums">
              <span className="text-slate-600">{dateTimeShort(r.started_at, locale)}</span>
              <span className={r.status === "FAILED" ? "text-red-700" : ""}>{r.status === "SUCCEEDED" ? t("synced", { orders: r.purchase_orders, lines: r.lines }) : t(`status.${r.status}`)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
