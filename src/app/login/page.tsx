import { memberEmail } from "@/lib/server/member";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Recover } from "./Recover";

export const metadata = { title: "My results", robots: { index: false } };

export default async function LoginPage({searchParams}:{searchParams:Promise<{return?:string}>}) {
  const returning=(await searchParams).return==="1";
  if (await memberEmail()) redirect(returning?"/dashboard?return=1":"/dashboard");
  return (
    <main className="world-view world-lake grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-6 flex justify-center">
          <Logo />
        </Link>
        <div className="rounded-2xl glass p-6">
          <h1 className="text-xl font-bold">Sign in or get started</h1>
          <p className="mt-2 text-sm text-muted-foreground">Access your results, saved places and billing with a code sent to your email.</p>
          <Recover returning={returning} />
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          <Link href="/start" className="underline underline-offset-4">
            Skip — just take the quiz
          </Link>
        </p>
      </div>
    </main>
  );
}
