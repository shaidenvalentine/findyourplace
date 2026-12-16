"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bookmark, Check, ChevronDown, RotateCcw, Thermometer } from "lucide-react";
import { AccountAction } from "./AccountAction";
import { Button } from "@/components/ui/button";
import { PlacePhoto } from "./PlacePhoto";
import { comparePlaces, defaultPlan, parsePlan, PLAN_KEY, priorities, seasons, type Plan, type PlanPlace } from "@/lib/planner";
import { PRICE_LABEL, PLUS_LABEL } from "@/lib/pricing";
import { logEvent } from "@/lib/analytics";

const usd = (amount: number) => "$" + amount.toLocaleString("en-US");
const control = "min-h-11 w-full rounded-xl border border-white/20 bg-[#101e29] px-3 text-base text-white";

export function Planner({ places, cloud, active, selling, fromReport }: { fromReport:boolean; places: PlanPlace[]; cloud:Plan|null; active:boolean; selling:boolean }) {
  const [plan, setPlan] = useState(cloud??defaultPlan);
  const [status, setStatus] = useState("");
  const [voted, setVoted] = useState(false);
  const [ready, setReady] = useState(false);
  const byId = useMemo(() => new Map(places.map(p => [p.id,p])), [places]);
  const changed = useRef(false);
  const dirty = useRef(false);
  const seen = useRef(false);
  const offer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        let draft: Plan | null = null;
        try {
          const pending = sessionStorage.getItem("fyp_planner_draft");
          if (pending) {
            sessionStorage.removeItem("fyp_planner_draft");
            if (!cloud && !fromReport) draft = parsePlan(JSON.parse(pending), new Set(byId.keys()));
          }
        } catch { /* Device storage may still work. */ }
        if (draft) {
          setPlan(draft);
          dirty.current = true;
          setStatus("Your comparison is back. Save it to keep this list.");
          setReady(true);
          return;
        }
        const saved = localStorage.getItem(PLAN_KEY);
        if (saved && (!cloud || fromReport)) {
          const value = parsePlan(JSON.parse(saved), new Set(byId.keys()));
          if (value) {
            setPlan(value);
            setStatus(fromReport && cloud ? "Showing your report’s top three. Your account list is unchanged." : "Saved shortlist restored on this device.");
            logEvent("planner_restore");
          } else setStatus(cloud ? "The device list is unavailable. Showing your account list." : "The saved list is unavailable. Showing examples.");
        }
      } catch { setStatus("Couldn’t load a saved list. You can still compare places."); }
      setReady(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [byId,cloud,fromReport]);

  useEffect(() => {
    if (!offer.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (seen.current || !entries.some(e => e.isIntersecting)) return;
      seen.current = true;
      logEvent("membership_view");
      observer.disconnect();
    }, { threshold: 0.5 });
    observer.observe(offer.current);
    return () => observer.disconnect();
  }, []);

  function change(data: Partial<Plan>) {
    setPlan(prev => ({...prev, ...data}));
    dirty.current=true;
    setStatus("Unsaved changes");
    if (!changed.current) {
      changed.current = true;
      logEvent("planner_edit");
    }
  }
  function persist(clear: boolean) {
    try {
      if (clear) {
        localStorage.removeItem(PLAN_KEY);
        setPlan(cloud??defaultPlan);
        setStatus(cloud?"Device list cleared. Showing your account list.":"Shortlist cleared. Showing examples.");
      } else {
        localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
        setStatus("Saved in this browser. Open the planner here to return.");
        logEvent("planner_save");
      }
      dirty.current=false;
    } catch { setStatus("Browser storage is unavailable. Your changes are only on this page."); }
  }
  const selected = plan.ids.flatMap(id => byId.get(id) ?? []);
  const {rows, leaders, withinBudget} = comparePlaces(selected, plan);
  const focus = priorities[plan.priority].toLowerCase();

  return (
    <>
      <div className="pb-7 pt-8 sm:pt-14">
        <p className="text-xs font-semibold uppercase tracking-[.22em] text-teal-200">Free planner</p>
        <h1 className="mt-3 text-balance text-4xl font-light tracking-[-.045em] sm:text-6xl">Three places. One next move.</h1>
        <p className="mt-3 max-w-xl text-white/80">Start with these examples or pick your own three. See what fits your budget and what changes with the seasons.</p>
      </div>
      <fieldset disabled={!ready} className="glass grid gap-5 rounded-3xl p-5 sm:grid-cols-3">
        <legend className="sr-only">Shortlist preferences</legend>
        <label className="flex flex-col justify-between gap-3 text-sm">
          <span className="flex justify-between">Monthly budget <strong className="text-teal-200">{usd(plan.ceiling)}</strong></span>
          <input className="h-9 w-full accent-teal-300" aria-label="Monthly budget in US dollars" type="range" min={500} max={10000} step={100} value={plan.ceiling}
            onChange={e => change({ceiling:Number(e.target.value)})} />
        </label>
        <label className="flex flex-col gap-2 text-sm">What matters most?
          <select className={control} value={plan.priority} onChange={e => change({priority:e.target.value as Plan["priority"]})}>
            {Object.entries(priorities).map(([key,value]) => <option value={key} key={key}>{value}</option>)}
          </select>
        </label>
        <div>
          <p className="mb-2 text-sm">Time of year</p>
          <div role="group" aria-label="Time of year" className="flex rounded-xl bg-black/30 p-1">
            {(Object.keys(seasons) as Plan["season"][]).map(k => <button type="button" key={k} aria-pressed={plan.season === k}
              className="min-h-10 flex-1 rounded-lg text-sm aria-pressed:bg-teal-100 aria-pressed:font-semibold aria-pressed:text-slate-900"
              onClick={() => change({season:k})}>{seasons[k]}</button>)}
          </div>
        </div>
      </fieldset>
      <p aria-live="polite" className="my-6 text-lg font-medium text-teal-100">
        {withinBudget === 0 ? "No confirmed fit at this budget. Try a different place or raise the limit."
          : !leaders.length ? "No comparable scores for the places in budget."
          : leaders.length > 1 ? leaders.join(" and ") + " tie for " + focus + " among the places in budget."
          : leaders[0] + (withinBudget === 1 ? " is the only place within your budget." : " leads on " + focus + " within your budget.")}
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        {rows.map(({place, temperature, balance, metric},i) => (
          <article key={i} className="min-w-0 overflow-hidden rounded-3xl border border-white/15 bg-[#101c25]/95">
            <div className="relative">
              <PlacePhoto location={place} w={560} priority decorative rounded="rounded-none" className="h-52 bg-gradient-to-br from-teal-900 to-slate-800" scrim />
              <div className="absolute inset-x-4 bottom-4">
                <span className="sr-only">Comparison {i + 1}</span>
                <p className="mb-1 text-sm font-medium text-white">{place.country}</p>
                <label className="relative flex items-center">
                  <select className="w-full appearance-none truncate rounded-xl border border-white/30 bg-black/50 px-3 py-2 pr-9 text-xl text-white backdrop-blur-md"
                    aria-label={"Place " + (i+1)} disabled={!ready} value={place.id}
                    onChange={e => change({ids:plan.ids.map((id,n) => n === i ? e.target.value : id)})}>
                    {places.map(p => <option className="bg-slate-900" key={p.id} value={p.id} disabled={p.id !== place.id && plan.ids.includes(p.id)}>{p.name}</option>)}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 size-5" />
                </label>
              </div>
            </div>
            <div className="p-5">
              <p className="text-sm text-white/65">Estimated monthly spend</p>
              <p className="mt-1 text-3xl font-light">{balance == null ? "Unknown" : usd(plan.ceiling - balance)}</p>
              <p className={balance != null && balance < 0 ? "text-sm text-amber-200" : "text-sm text-teal-200"}>
                {balance == null ? "Check local costs" : balance === 0 ? "At your limit" : usd(Math.abs(balance)) + (balance < 0 ? " over budget" : " under budget")}
              </p>
              <div className="mt-5 flex justify-between border-t border-white/10 pt-4 text-sm">
                <span className="flex items-center gap-1"><Thermometer className="size-4" />{seasons[plan.season]}</span>
                <strong>{temperature == null ? "Unknown" : temperature + " °C"}</strong>
              </div>
              <div className="mt-3 flex justify-between text-sm"><span>{priorities[plan.priority]}</span><strong>{metric == null ? "Unknown" : metric + "/100"}</strong></div>
              <Link className="mt-5 inline-flex items-center gap-1 text-sm text-teal-100 hover:underline" href={"/places/"+place.id}>Explore {place.name} <ArrowUpRight className="size-4"/></Link>
            </div>
          </article>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button variant="gradient" disabled={!ready} onClick={() => persist(false)}><Bookmark /> Save on this device</Button>
        <Button variant="outline" disabled={!ready} onClick={() => persist(true)}><RotateCcw /> {cloud?"Clear device list":"Clear list"}</Button>
        {active && ready && <AccountAction kind="save" plan={plan} title="Save to account"/>}
        {cloud && <Button variant="outline" onClick={()=>{
          try{
            const local=parsePlan(JSON.parse(localStorage.getItem(PLAN_KEY)??"null"),new Set(byId.keys()));
            if(local){setPlan(local);setStatus("Device list loaded. Save to account to replace your shortlist.");}
            else setStatus("No list saved on this device.");
          }catch{setStatus("Device list unavailable.");}
        }}>Load device list</Button>}
        <span role="status" className="text-sm text-teal-100">{status}</span>
      </div>
      <p className="mt-4 max-w-3xl text-sm leading-relaxed text-white/70">Costs are estimates in USD. Temperatures use local summer and winter averages. Season changes the temperature shown. The comparison uses your budget and selected priority. These are planning estimates, so check current prices and weather before booking.</p>
      {(active || selling) && <section className="glass mt-10 rounded-3xl p-5 sm:p-7" aria-labelledby="compare-options">
        <h2 id="compare-options" className="text-2xl">What’s included?</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/80">Keep a single report forever or unlock every quiz with Plus. You can compare places for free.</p>
        <table className="mt-5 w-full table-fixed text-left text-xs leading-relaxed sm:text-sm">
          <caption className="sr-only">Compare the free planner, one-time report and monthly membership</caption>
          <thead><tr className="text-teal-100">
            <th scope="col" className="w-[37%] pb-3 font-medium">Features</th>
            <th scope="col" className="w-[14%] pb-3 text-center">Free</th>
            <th scope="col" className="pb-3 text-center">Report<br/><span className="font-normal">{PRICE_LABEL} once</span></th>
            <th scope="col" className="pb-3 text-center">Plus<br/><span className="font-normal">{PLUS_LABEL} monthly</span></th>
          </tr></thead>
          <tbody>{[
            ["Fit preview and three-place comparison","Yes","Yes","Yes"],
            ["Full personal ranking and download","—","One quiz","Every quiz"],
            ["Online report access","—","Always","Paid period"],
            ["Shortlist saved across devices","—","—","Yes"],
            ["Monthly ideas and cost changes","—","—","Yes"],
          ].map(([feature,...cells])=><tr key={feature} className="border-t border-white/15">
            <th scope="row" className="py-3 pr-2 font-normal text-white/80">{feature}</th>
            {cells.map((value,i)=><td key={i} className={value!=="—"?"px-0.5 text-center text-teal-100":"text-center text-white/60"}>{value!=="—"?value:<><span aria-hidden>—</span><span className="sr-only">Not included</span></>}</td>)}
          </tr>)}</tbody>
        </table>
        <p className="mt-3 text-xs leading-relaxed text-white/70">Prices in USD plus applicable tax. Plus renews monthly until you cancel in Account. Cost changes appear when we update our estimates. Cancelling keeps your purchased reports available.</p>
      </section>}
      <div className="mt-10 grid gap-5 sm:grid-cols-2">
        <div className="glass rounded-3xl p-6">
          <p className="text-sm text-teal-100">Personal report · {PRICE_LABEL} once</p>
          <h2 className="mt-3 text-2xl">Which places fit your life?</h2>
          <p className="my-4 text-white/80">Get a free fit preview. A one-time purchase reveals your full ranking, reasons and trade-offs.</p>
          <Button asChild variant="gradient"><Link href="/start">Get my free preview</Link></Button>
        </div>
        {active || selling ? <div className="glass rounded-3xl p-6">
          <p className="text-sm text-teal-100">Find Your Place Plus · {PLUS_LABEL}/month</p>
          <h2 className="mt-3 text-2xl">{active?"Your monthly picks":"Keep exploring"}</h2>
          <p className="my-4 text-white/80">Save your shortlist across devices, see monthly alternatives and track changes to our cost estimates. Includes full results and downloads for every quiz while subscribed.</p>
          <Button asChild variant="gradient"><Link href="/dashboard" onClick={e=>{
            if(active || !dirty.current)return;
            try { sessionStorage.setItem("fyp_planner_draft",JSON.stringify(plan)); }
            catch { if(!confirm("This browser cannot keep your unsaved list. Continue to membership?")) e.preventDefault(); }
          }}>{active?"Open my account":"Review membership"}</Link></Button>
        </div> : <div ref={offer} className="glass rounded-3xl p-6">
          <p className="text-sm text-teal-100">Membership idea · {PLUS_LABEL}/month</p>
          <h2 className="mt-3 text-2xl">Planning more than one move?</h2>
          <p className="my-4 text-white/80">Would you pay for updated cost alerts for your shortlist and a new personalized set of places each month?</p>
          {voted ? <p role="status" className="flex items-center gap-2 text-teal-100"><Check /> Thanks for your feedback.</p>
            : <div className="flex flex-wrap gap-2">{[["Yes, I’d consider it","membership_yes"],["No thanks","membership_no"]].map(([title,event]) =>
              <Button key={event} variant="outline" onClick={() => {logEvent(event === "membership_yes" ? "membership_yes" : "membership_no");setVoted(true);}}>{title}</Button>)}</div>}
          <p className="mt-3 text-xs text-white/70">Feedback only. No signup, payment or subscription.</p>
        </div>}
      </div>
    </>
  );
}
