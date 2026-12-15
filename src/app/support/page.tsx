"use client";
import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function Support() {
  const [state,setState]=useState("");
  const [reference,setReference]=useState("");
  return <main className="world-view world-lake min-h-dvh px-5 py-12">
    <div className="mx-auto max-w-md"><Link href="/"><Logo/></Link>
    <div className="mt-8 rounded-3xl glass p-6">
      <h1 className="text-3xl">Email support</h1>
      {state==="sent" ? <p role="status" className="mt-5">Your message was submitted. {reference && <>Your reference is <strong>#{reference}</strong>. </>}Look for a reply at the address you entered.</p> :
      <form className="mt-4 grid gap-4" onSubmit={async e=>{
        e.preventDefault();
        if(state==="sending")return;
        setState("sending");
        try {
          const res=await fetch("/api/support",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),signal:AbortSignal.timeout(14000)});
          if(res.ok)setReference((await res.json()).reference);
          setState(res.ok?"sent":res.status===429?"limited":"error");
        } catch {setState("error");}
      }}>
        <p className="text-sm text-white/75">For a missing report or billing question, include your order number. Keep login codes, private links and card details out of your message.</p>
        <label className="grid gap-2 text-sm">Your email<Input name="email" autoComplete="email" required type="email" maxLength={254}/></label>
        <label className="grid gap-2 text-sm">How can we help?<textarea className="rounded-xl border border-white/20 bg-black/20 p-3 text-base" name="message" required maxLength={3000} rows={5}/></label>
        <Button variant="gradient" disabled={state==="sending"}>{state==="sending"?"Sending…":"Send email"}</Button>
        {(state==="error" || state==="limited") && <p role="alert">We couldn’t confirm delivery. {state==="limited"?"Please wait 15 minutes.":"Please try again later."} You can also <a className="underline" href="https://www.instagram.com/shaiden/">message @shaiden</a>.</p>}
      </form>}
      <div className="mt-6 flex flex-wrap gap-4 text-sm underline"><Link href="/dashboard">Account and billing</Link><Link href="/">Home</Link></div>
    </div></div>
  </main>
}
