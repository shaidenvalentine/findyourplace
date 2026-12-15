"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Plan } from "@/lib/planner";

async function action(payload:object) {
  return fetch("/api/membership",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
}

export function AccountAction({kind,title,id,plan}:{kind:"logout"|"checkout"|"billing"|"save"|"clear";title:string;id?:string;plan?:Plan}) {
  const [busy,setBusy]=useState(false);
  const [agree,setAgree]=useState(false);
  const [error,setError]=useState("");
  async function run(){
    if(busy)return;
    if(kind==="clear" && !confirm("Delete your account shortlist and its cost history?"))return;
    if(kind==="save" && !confirm("Replace your account shortlist and start watching costs from today?"))return;
    setBusy(true);setError("");
    try{
      const r=await action({action:kind,id,plan,confirm:agree});
      if(r.status===401)return location.replace("/login");
      if(r.status===409){setError("You may already have a checkout or membership. Check your inbox and account before trying again. An unfinished checkout expires after 17 minutes.");return;}
      if(!r.ok)throw new Error();
      const data=await r.json();
      if(kind==="logout")return location.replace("/");
      if(kind==="billing" || kind==="checkout"){
        if(!data.url)throw new Error();
        return location.assign(data.url);
      }
      location.replace("/dashboard");
    }catch{setError("We couldn’t confirm that change. Refresh your account or email support before trying again.");}
    finally{setBusy(false);}
  }
  return <div className="grid justify-items-start gap-3">
    {kind==="checkout" && <label className="flex max-w-lg items-start gap-3 text-sm"><input className="mt-1 size-4 shrink-0 accent-teal-300" type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/>
      <span>I agree to $9.99 USD per month plus applicable tax, automatically renewed until I cancel in Account. The $29 report is separate. <Link className="underline" href="/terms">Terms</Link></span></label>}
    <Button variant={kind==="checkout" || kind==="save"?"gradient":kind==="logout"?"ghost":"outline"}
      disabled={busy || (kind==="checkout" && !agree)} onClick={run}>{busy?"Please wait…":title}</Button>
    {error && <p role="alert" className="max-w-md text-sm text-amber-100">{error} <a href="/support" className="underline">Email support</a></p>}
  </div>
}

export function CheckMembership(){
  const [waiting,setWaiting]=useState(true);
  useEffect(()=>{
    let live=true;
    let count=0;
    let timer:ReturnType<typeof setTimeout>;
    async function check(){
      try{
        const r=await action({action:"status"});
        if(live && r.ok && (await r.json()).active){location.replace("/dashboard");return;}
      }catch{}
      if(!live)return;
      if(++count>=6){setWaiting(false);return;}
      timer=setTimeout(check,2500);
    }
    void check();
    return ()=>{live=false;clearTimeout(timer);};
  },[]);
  return <div role="status" className="glass rounded-2xl p-5">
    {waiting?"Checking your membership…":"We haven’t received confirmation yet. Please don’t pay again. If you used a different checkout email, sign in with that address."}
    {!waiting && <p className="mt-3 space-x-4 underline"><a href="/dashboard?return=1">Check again</a><Link href="/support">Email support</Link></p>}
  </div>
}
