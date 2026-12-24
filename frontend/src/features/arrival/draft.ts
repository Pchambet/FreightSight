import type { Draft } from "./model";

/**
 * A calculation on its way from the public page to a new account. It crosses in the visitor's own
 * browser, invoice included: nothing is sent anywhere before there is an account to send it to. It is
 * written only when they ask to keep it, and erased as soon as it is recorded.
 */
const DB = "freightsight";
const STORE = "arrival";
const KEY = "draft";
/** A calculation left behind on a shared computer does not wait there for ever. */
const KEPT_MS = 24 * 3_600_000;

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(DB, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const tx = db.transaction(STORE, mode);
      const asked = work(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(asked.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

export const keepDraft = (draft: Draft) => run("readwrite", (s) => s.put({ draft, at: Date.now() }, KEY));
export const dropDraft = () => run("readwrite", (s) => s.delete(KEY)).catch(() => undefined);

export async function keptDraft(): Promise<Draft | null> {
  const kept = (await run("readonly", (s) => s.get(KEY)).catch(() => undefined)) as { draft: Draft; at: number } | undefined;
  if (!kept) return null;
  if (Date.now() - kept.at < KEPT_MS) return kept.draft;
  await dropDraft();
  return null;
}
