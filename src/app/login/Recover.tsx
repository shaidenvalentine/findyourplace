"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function Recover({returning}:{returning:boolean}) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/recover", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: checking ? code : undefined }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.status === 202) setChecking(true);
      else if (res.ok) window.location.replace(returning?"/dashboard?return=1":"/dashboard");
      else if (res.status === 429) setError("Too many requests. Please wait 15 minutes before trying again.");
      else if (res.status === 403) setError("Invalid or expired code. Use the most recent code or request a new one.");
      else if (res.status === 400) setError("Check the details and try again.");
      else throw new Error();
    } catch {
      setError("We couldn’t confirm sign-in. Try again in a minute or contact support below.");
    } finally { setBusy(false); }
  }

  return <form className="mt-4 grid gap-4" onSubmit={e => { e.preventDefault(); void submit(); }}>
    <label className="grid gap-2 text-sm">Email address
      <Input type="email" value={email} onChange={e => setEmail(e.target.value)} required readOnly={checking || busy} autoComplete="email" />
    </label>
    {checking && <>
      <p role="status" className="text-sm text-muted-foreground">Check your email for a sign-in code. It expires in 10 minutes. If you requested another code within a minute, use the previous one.</p>
      <label className="grid gap-2 text-sm">8-digit code
        <Input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" required value={code} onChange={e => setCode(e.target.value.trim())} />
      </label>
    </>}
    {error && <p role="alert" className="text-sm">{error}</p>}
    <Button type="submit" disabled={busy} variant="gradient">{busy ? "Please wait…" : checking ? "Sign in" : "Email me a code"}</Button>
    {checking && <button className="text-sm underline" type="button" disabled={busy} onClick={() => {
      setChecking(false); setCode(""); setError("");
    }}>Change email or request a new code after a minute</button>}
    <p className="text-xs text-muted-foreground">Use your checkout email for past purchases. On a shared device, sign out when you’re done. <a href="/support" className="underline">Email support</a></p>
  </form>;
}
