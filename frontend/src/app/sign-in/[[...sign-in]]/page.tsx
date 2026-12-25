import { SignIn } from "@clerk/nextjs";
import Link from "@/components/ui/AppLink";
import Logo from "@/components/ui/Logo";

export default function SignInPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 p-6">
      <Link href="/"><Logo className="h-7" /></Link>
      <SignIn />
    </div>
  );
}
