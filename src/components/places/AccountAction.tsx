"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { logEvent } from "@/lib/analytics";
import { accountPath } from "@/lib/reportReturn";
import { PLUS_LABEL } from "@/lib/pricing";
import { Button } from "@/components/ui/button";
import type { Plan } from "@/lib/planner";

async function action(payload:object) {
  return fetch("/api/membership",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
}

export function AccountAction({kind,title,id,plan,runId}:{kind:"logout"|"checkout"|"billing"|"save"|"clear"|"restore";title:string;id?:string;plan?:Plan;runId?:string}) {
  const [busy,setBusy]=useState(false);
  const [agree,setAgree]=useState(false);
  const [error,setError]=useState("");
  async function run(){
    if(busy)return;
    if(kind==="clear" && !confirm("Delete your account shortlist and its cost history?"))return;
    if(kind==="save" && !confirm("Replace your account shortlist and start watching costs from today?"))return;
    setBusy(true);setError("");
    try{
      const r=await action({action:kind,id,plan,runId,confirm:agree});
      if(r.status===401)return location.replace(accountPath(false,runId,true));
      if(r.status===429){setError("Too many attempts. Please wait 15 minutes before retrying.");return;}
      if(r.status===409){
        if((await r.json()).existing)return location.replace(accountPath(false,runId));
        setError("You may already have a checkout or membership. Check your inbox and account before trying again. An unfinished checkout expires after 17 minutes.");return;}
      if(!r.ok)throw new Error();
      const data=await r.json();
      if(kind==="restore"){
        if(data.found)return location.replace(accountPath(false,runId));
        setError("We couldn’t find a current Plus membership for this email. If you paid, check the email on your receipt before trying again.");
        return;
      }
      if(kind==="logout")return location.replace("/");
      if(kind==="billing" || kind==="checkout"){
        if(!data.url)throw new Error();
        if(kind==="checkout")logEvent("checkout_start",{runId});
        return location.assign(data.url);
      }
      location.replace(accountPath(false,runId));
    }catch{setError("We couldn’t confirm that change. Refresh your account or email support before trying again.");}
    finally{setBusy(false);}
  }
  return <div className="grid justify-items-start gap-3">
    {kind==="checkout" && <label className="flex max-w-lg items-start gap-3 text-sm"><input className="mt-1 size-4 shrink-0 accent-teal-300" type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/>
      <span>I agree to {PLUS_LABEL} USD per month plus applicable tax. Plus renews automatically until I cancel in Account. Full results are included through the paid period. <Link className="underline" href="/terms">Terms</Link></span></label>}
    <Button variant={kind==="checkout" || kind==="save"?"gradient":kind==="logout"?"ghost":"outline"}
      disabled={busy || (kind==="checkout" && !agree)} onClick={run}>{busy?"Please wait…":title}</Button>
    {error && <p role="alert" className="max-w-md text-sm text-amber-100">{error} <a href="/support" className="underline">Email support</a></p>}
  </div>
}

export function CheckMembership({runId}:{runId?:string}){
  const [waiting,setWaiting]=useState(true);
  useEffect(()=>{
    let live=true;
    let count=0;
    let timer:ReturnType<typeof setTimeout>;
    async function check(){
      try{
        const r=await action({action:count===2?"restore":"status"});
        if(live && r.status===401){location.replace(accountPath(true,runId,true));return;}
        if(r.ok){
          const data=await r.json();
          if(live && (data.active || data.found)){location.replace(accountPath(false,runId));return;}
        }
      }catch{}
      if(!live)return;
      if(++count>=6){setWaiting(false);return;}
      timer=setTimeout(check,2500);
    }
    void check();
    return ()=>{live=false;clearTimeout(timer);};
  },[runId]);
  return <div aria-live="polite" className="glass rounded-2xl p-5">
    {waiting?"Checking your membership…":"We haven’t received confirmation yet. Please don’t pay again. If you used a different checkout email, sign in with that address."}
    {!waiting && <p className="mt-3 space-x-4 underline"><a href={accountPath(true,runId)}>Check again</a><Link href="/support">Email support</Link></p>}
  </div>
}
