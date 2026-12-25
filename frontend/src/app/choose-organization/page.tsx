import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Logo from "@/components/ui/Logo";
import NameCompany from "./NameCompany";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.chooseOrganization");
  return { title: t("title") };
}

/**
 * Two cases land here: a freshly signed-in user whose session is `pending` (Clerk's
 * choose-organization task), and an active user with no active organization.
 */
export default async function ChooseOrganizationPage() {
  const [a, t] = await Promise.all([auth(), getTranslations("auth.chooseOrganization")]);
  if (a.isAuthenticated && a.orgId) redirect("/overview");
  if (!a.isAuthenticated && a.sessionStatus !== "pending") redirect("/sign-in");

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-10 p-6">
      <Logo className="h-7" />
      <NameCompany
        pending={a.sessionStatus === "pending"}
        words={{ title: t("title"), body: t("body"), name: t("name"), create: t("create"), creating: t("creating"), failed: t("failed") }}
      />
    </main>
  );
}
