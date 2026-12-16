import { PLUS_LABEL } from "@/lib/pricing";
import { accountPath, reportId } from "@/lib/reportReturn";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { AccountAction, CheckMembership } from "@/components/places/AccountAction";
import { PlacePhoto } from "@/components/places/PlacePhoto";
import { memberEmail } from "@/lib/server/member";
import { accessible,config,offerOpen,subscriptions } from "@/lib/server/membership";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { monthlyPlan } from "@/lib/plus";
import { parsePlan, priorities, seasons } from "@/lib/planner";
import { LOCATIONS } from "@/data/locations";

export const metadata={title:"Your account",robots:{index:false}};
const money=(v:number)=>"$"+v.toLocaleString("en-US");
const date=(s:string)=>new Date(s).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
const temp=(n:number|null|undefined)=>n==null?"Unknown":n+"°C";

export default async function Dashboard({searchParams}:{searchParams:Promise<{return?:string;report?:string}>}){
  const returning=(await searchParams).return==="1";
  const runId=reportId((await searchParams).report);
  const email=await memberEmail();
  if(!email)redirect(accountPath(returning,runId,true));
  const db=getSupabaseAdmin()!;
  const c=config();
  const [reports,save,subs]=await Promise.all([
    db.from("result_delivery").select("run_id,created_at").eq("email",email).order("created_at",{ascending:false}),
    db.from("member_plans").select("plan,baseline,saved_at").eq("email",email).maybeSingle(),
    c?subscriptions(email,c).catch(()=>null):[],
  ]);
  const active=subs?.some(s=>accessible(s));
  if(runId && (active || reports.data?.some(r=>r.run_id===runId))) redirect("/results/"+runId);
  const savedReports=active && c ? await db.from("member_reports").select("run_id,created_at").eq("email",email)
    .eq("sandbox",c.sandbox).order("created_at",{ascending:false}) : null;
  const current=subs?.filter(s=>s.status!=="expired");
  const plan=parsePlan(save.data?.plan,new Set(LOCATIONS.map(p=>p.id)));
  const info=active && plan ? monthlyPlan(LOCATIONS,plan,save.data?.baseline??{}) : null;
  const month=new Date().toLocaleDateString("en-US",{month:"long",timeZone:"UTC"});
  return <main className="world-view world-alpine min-h-dvh">
    <div className="mx-auto max-w-5xl space-y-7 px-4 pb-20">
      <header className="flex min-h-16 flex-wrap items-center justify-between gap-2">
        <Link href="/"><Logo/></Link><AccountAction kind="logout" title="Sign out"/>
      </header>
      <div><p className="mb-2 text-xs uppercase tracking-[.16em] text-teal-200">{active?"Find Your Place Plus":"Your account"}{c?.sandbox?" · Test mode":""}</p>
        <h1 className="text-4xl font-light tracking-tight sm:text-5xl">Your places</h1>
        <p className="mt-3 break-all text-sm text-white/75">{email}</p>
        <nav className="mt-4 flex flex-wrap gap-5 text-sm text-teal-100 underline underline-offset-4"><Link href="/planner">Planner</Link><a href="#billing">Membership &amp; billing</a><Link href="/support">Email support</Link></nav>
      </div>
      {returning && !current?.length && <CheckMembership runId={runId}/>}
      {save.error ? <p>We couldn’t load your saved places. Please refresh.</p> : info && plan ?
        <><section className="glass rounded-3xl p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl">Your cost watch</h2><Link className="underline" href="/planner">Edit shortlist</Link></div>
          <p className="mt-2 text-sm text-white/70">{money(plan.ceiling)} monthly limit · {priorities[plan.priority]} · {seasons[plan.season]}</p>
          <ul className="mt-4 divide-y divide-white/15">{info.shortlist.map(({place,change,balance,temperature})=>
            <li className="flex flex-wrap items-center justify-between gap-3 py-4" key={place.id}>
              <Link href={"/places/"+place.id} className="flex items-center gap-3"><div className="relative size-14 overflow-hidden rounded-xl"><PlacePhoto location={place} className="absolute inset-0 size-full object-cover" decorative/></div>
                <span>{place.name}<span className="block text-sm text-white/65">{temp(temperature)} · {balance==null?"Cost unknown":balance===0?"At limit":money(Math.abs(balance))+(balance>0?" under":" over")}</span></span></Link>
              <span className="text-right">{place.monthly_budget_usd?money(place.monthly_budget_usd):"—"}<span className="block text-sm text-teal-100">{change==null?"No comparison":change===0?"Unchanged":money(Math.abs(change))+(change>0?" increase":" decrease")}</span></span>
            </li>)}</ul>
          <p className="mt-3 text-xs leading-relaxed text-white/65">Compares our USD estimates with your saved list from {date(save.data!.saved_at)}. Updates appear here when we revise our data. Prices are estimates, and local listings may differ.</p>
        </section>
        <section><h2 className="text-2xl">{month} ideas for you</h2>
          <p className="my-3 text-sm text-white/75">Each month we rotate through up to nine alternatives within your budget, ranked by {priorities[plan.priority].toLowerCase()}. Temperatures are seasonal averages.</p>
          {!info.picks.length && <p>No other places fit this limit. <Link className="underline" href="/planner">Adjust budget</Link></p>}
          <div className="grid gap-4 sm:grid-cols-3">{info.picks.map(({place,temperature,opposite,metric})=>
            <Link key={place.id} href={"/places/"+place.id} className="glass overflow-hidden rounded-2xl">
              <div className="relative h-36 bg-teal-900"><PlacePhoto location={place} className="absolute inset-0 size-full object-cover" rounded="" scrim decorative/>
                <h3 className="absolute bottom-3 left-4 text-xl drop-shadow">{place.name} ↗</h3></div>
              <div className="space-y-1 p-4 text-sm"><p>{money(place.monthly_budget_usd!)} / month</p><p>{priorities[plan.priority]} · {metric}/100</p>
                <p className="text-teal-100">{seasons[plan.season]} · {temp(temperature)}</p><p>{seasons[plan.season==="jan"?"jul":"jan"]} · {temp(opposite)}</p></div>
            </Link>)}</div>
        </section></> : active && <section className="glass rounded-3xl p-6"><h2 className="text-2xl">Choose your three places</h2><p className="my-3">Set your budget and save a shortlist to your account for monthly suggestions and cost updates.</p><Link href="/planner" className="underline">Open planner →</Link></section>}
      <div className={runId?"mx-auto max-w-xl":"grid items-start gap-5 md:grid-cols-2"}>
        {!runId && (
        <section className="glass space-y-4 rounded-3xl p-6"><h2 className="text-2xl">Your reports</h2>
          {active && <Link className="block underline" href="/start">Take a new quiz with Plus</Link>}
          {savedReports?.error && <p>We couldn’t load your Plus reports. Please refresh.</p>}
          {savedReports?.data?.map(r=><a key={r.run_id} className="block underline" href={"/results/"+r.run_id}>Plus report · {date(r.created_at)} ↗</a>)}
          {reports.error?<p>We couldn’t check your purchases. Please try again.</p>:reports.data?.length?reports.data.map(r=>
            <a className="block underline" href={"/results/"+r.run_id} key={r.run_id}>Open report · {date(r.created_at)} ↗</a>):active?null:<p>No permanent report linked here yet. If you paid before, use the link on your receipt or <Link className="underline" href="/support">email support</Link>. Please don’t pay again.</p>}
          {!active && <Link className="block text-teal-100 underline" href="/start">Start a free preview</Link>}
        </section>)}
        <section id="billing" className="glass scroll-mt-4 space-y-4 rounded-3xl p-6">
          <h2 className="text-2xl">{runId && !current?.length && !returning ? "Open your full results with Plus" : "Membership & billing"}</h2>
          {!subs ? <p>Billing is unavailable. Please refresh or contact support.</p> : current?.length?current.map(s=>
            <div className="space-y-3" key={s.subscription_id}>
              <p>Plus · {s.status.replace("_"," ")}{s.status==="cancelled" && s.ends_at?" · Ends "+date(s.ends_at):s.status==="active" && s.renews_at?" · Renews "+date(s.renews_at):""}</p>
              {s.status==="past_due" ? <p>Your last renewal failed. Update your payment method in billing{s.renews_at?" before the next attempt on "+date(s.renews_at):""}. Please don’t buy another subscription.</p>
                : !accessible(s) && <p>Plus access is inactive. Refresh billing if you’ve already paid.</p>}
              <AccountAction kind="billing" id={s.subscription_id} title={s.status==="cancelled"?"Manage billing":"Manage billing and cancel"}/>
              <p className="text-sm text-white/75">Open Lemon Squeezy to update your payment method or manage renewal. Cancelling stops the next renewal. Access continues until the end of your paid period.</p>
            </div>):returning?<p>Waiting for your billing status. Keep your receipt.</p>:offerOpen()?<>
              <p>Plus · {PLUS_LABEL} USD/month</p><p className="text-sm">{runId ? "After checkout you’ll return to your full ranking and download." : "Get full results and downloads for every quiz."} Compare seasons, save three places and see monthly ideas and cost updates. Use the email above at checkout. <Link className="underline" href="/planner#compare-options">Compare options</Link></p>
              <AccountAction kind="checkout" runId={runId} title={c?.sandbox?"Open test checkout":"Continue to checkout"}/>
            </>:<p>Plus enrollment is currently closed.</p>}
          {c && (!returning || current?.length) ? <AccountAction kind="restore" runId={runId} title={current?.length?"Refresh billing":"Already paid? Restore Plus"}/> : null}
          {runId ? <a className="block text-sm underline" href={"/results/"+runId}>Back to my preview</a> :
            <p className="text-sm text-white/75">One-time reports stay yours after cancellation.</p>}
        </section>
      </div>
      {save.data && <AccountAction kind="clear" title="Delete account shortlist"/>}
      <p className="text-sm text-white/75">Need help or want to delete your account? <Link className="underline" href="/support">Email support</Link></p>
    </div>
  </main>;
}
