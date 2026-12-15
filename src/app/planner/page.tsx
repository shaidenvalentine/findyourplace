import { memberEmail } from "@/lib/server/member";
import { accessible, config, offerOpen, subscriptions } from "@/lib/server/membership";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { parsePlan } from "@/lib/planner";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { LOCATIONS } from "@/data/locations";
import { toPlanPlace } from "@/lib/planner";
import { Planner } from "@/components/places/Planner";

export const metadata: Metadata = {
  title: "Compare three places",
  description: "Compare three places on monthly spending, seasonal temperatures and everyday priorities.",
  alternates: { canonical: "/planner" },
};

export default async function PlannerPage({searchParams}:{searchParams:Promise<{source?:string}>}) {
  const fromReport=(await searchParams).source==="report";
  const email=await memberEmail(), c=config();
  const active=!!(email && c && (await subscriptions(email,c).catch(()=>[])).some(s=>accessible(s)));
  const record=active && email ? await getSupabaseAdmin()?.from("member_plans").select("plan").eq("email",email).maybeSingle():null;
  const cloud=parsePlan(record?.data?.plan,new Set(LOCATIONS.map(p=>p.id)));
  const places = LOCATIONS.map(toPlanPlace).sort((a,b) => a.name.localeCompare(b.name));
  return (
    <main className="world-view world-alpine min-h-dvh">
      <div className="mx-auto max-w-6xl px-4 pb-16">
        <header className="flex h-16 items-center justify-between gap-3">
          <Link href="/" aria-label="Find Your Place home"><Logo /></Link><Link className="text-sm hover:underline" href="/dashboard">Account</Link>
        </header>
        <Planner fromReport={fromReport} places={places} cloud={cloud} active={active} selling={offerOpen()} />
      </div>
    </main>
  );
}
