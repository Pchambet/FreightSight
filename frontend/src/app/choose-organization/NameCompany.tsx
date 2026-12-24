"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { OrganizationList, TaskChooseOrganization, useOrganizationList } from "@clerk/nextjs";
import { btnPrimary, input } from "@/components/layout/AppShell";

type Words = { title: string; body: string; name: string; create: string; creating: string; failed: string };

/**
 * One field: the company's name. Clerk's own screen also asks a newcomer for a logo and an "identifier
 * (slug)", which nobody importing chairs can answer. It still shows to someone who was invited, or who
 * already belongs to a company: there is something to choose from then.
 */
export default function NameCompany({ pending, words }: { pending: boolean; words: Words }) {
  const router = useRouter();
  const { isLoaded, createOrganization, setActive, userMemberships, userInvitations, userSuggestions } = useOrganizationList({ userMemberships: true, userInvitations: true, userSuggestions: true });
  const [name, setName] = useState("");
  const [state, setState] = useState<"idle" | "creating" | "failed">("idle");
  // Created once: when only the step after it failed, trying again does not make a second company.
  const created = useRef<string | null>(null);
  const lists = [userMemberships, userInvitations, userSuggestions];
  if (!isLoaded || lists.some((l) => l?.isLoading)) return <div className="h-64" />;
  if (lists.some((l) => (l?.count ?? 0) > 0)) {
    return pending ? <TaskChooseOrganization redirectUrlComplete="/overview" /> : <OrganizationList hidePersonal afterSelectOrganizationUrl="/overview" afterCreateOrganizationUrl="/start" />;
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!createOrganization || !setActive || !name.trim()) return;
    setState("creating");
    try {
      created.current ??= (await createOrganization({ name: name.trim() })).id;
      await setActive({ organization: created.current });
      router.push("/start");
    } catch {
      setState("failed");
    }
  }

  return (
    <form onSubmit={create} className="w-full max-w-sm space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">{words.title}</h1>
        <p className="mt-1 text-slate-600">{words.body}</p>
      </div>
      <input aria-label={words.name} placeholder={words.name} autoFocus autoComplete="organization" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={`${input} py-3 text-base`} />
      {state === "failed" ? <p role="alert" className="text-sm text-red-700">{words.failed}</p> : null}
      <button type="submit" disabled={state === "creating" || !name.trim()} className={`${btnPrimary} w-full py-3 text-base`}>{state === "creating" ? words.creating : words.create}</button>
    </form>
  );
}
