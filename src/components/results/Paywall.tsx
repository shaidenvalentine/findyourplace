"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PRICE_LABEL } from "@/lib/pricing";
import { loadRunLocal } from "@/lib/run";
import { LOCATION_COUNT } from "@/data/locations";
import { track } from "@/lib/analytics";
import { Check, Loader2, Lock, ShieldCheck } from "lucide-react";

const includesFor = (count: number) => [
  "The name of your #1 place, revealed",
  "Your move plan — the steps to actually get there",
  `The full ranking of ${count} places`,
  "Reasons and trade-offs for your top matches",
  "A downloadable copy of your ranking",
];

export function Paywall({
  count = LOCATION_COUNT,
  runId,
  onUnlocked,
}: {
  count?: number;
  runId: string;
  onUnlocked: () => void;
}) {
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  // Meta "AddToCart" — the user reached the gate. The core paid-intent signal.
  useEffect(() => {
    track("paywall_view", { runId });
  }, [runId]);

  async function startCheckout() {
    if (busy || !emailValid) return;
    setBusy(true);
    setErr(null);
    track("checkout_start", { runId }); // Meta "InitiateCheckout"
    try {
      // Email gate — captured BEFORE payment so the nurture list gets every checkout
      // starter. keepalive survives the immediate hand-off to hosted checkout.
      fetch("/api/capture-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), runId, stage: "paywall" }),
        keepalive: true,
      }).catch(() => {});

      // Include cached inputs as cold-lambda fallback so checkout never 404s.
      const cached = loadRunLocal(runId);
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId, email: email.trim(), inputs: cached?.inputs ?? null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout failed");

      // Hosted-checkout rails (Stripe or Lemon Squeezy) return a URL to hand off to.
      if (data.url) {
        window.location.href = data.url;
        return;
      }

      if (data.mode === "already-unlocked") return onUnlocked();
      if (data.mode !== "dev") throw new Error("Checkout unavailable");

      // Dev mode (no rail configured): simulate a verified unlock so the funnel completes.
      const unlock = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId, inputs: cached?.inputs ?? null }),
      });
      if (!unlock.ok) throw new Error("Unlock failed");
      onUnlocked();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <div className="animate-fade-up relative overflow-hidden rounded-2xl border border-accent/25 bg-card p-6 shadow-[0_20px_60px_hsl(210_40%_6%/0.45)]">
      {/* Accent halo — this is the storefront; give it a designed glow so it reads as the
          peak of the page, not a plain card sitting under the locked #1. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(60%_100%_at_50%_0%,hsl(var(--accent)/0.16),transparent_70%)]" />

      <p className="relative mb-4 text-sm text-muted-foreground">
        Explore your ranked places, compare their trade-offs, and use your results
        as a starting point for deciding where to visit or live.
      </p>

      <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        One-time unlock
      </div>
      <div className="mb-4 flex items-baseline gap-2.5">
        <span className="text-5xl font-light tabular-nums tracking-tight">{PRICE_LABEL}</span>
        <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">
          pay once
        </span>
      </div>

      <ul className="mb-5 flex flex-col gap-2">
        {includesFor(count).map((item) => (
          <li key={item} className="flex items-start gap-2 text-sm">
            <Check className="mt-0.5 size-4 shrink-0 text-success" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <Link href="/login" className="mb-4 block text-sm underline">Already paid? Find my results</Link>
      <Input
        type="email"
        inputMode="email"
        placeholder="you@email.com — for your purchase receipt"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        onBlur={() => setTouched(true)}
        aria-label="Email address"
        aria-invalid={touched && email.length > 0 && !emailValid}
        className="relative mb-1"
      />
      <p className="mb-3 min-h-4 text-xs text-muted-foreground">
        {touched && email.length > 0 && !emailValid
          ? "Enter a valid email for your purchase receipt."
          : "Use the same email at checkout to receive and recover your results."}
      </p>

      <Button
        className="w-full"
        size="lg"
        variant="gradient"
        onClick={startCheckout}
        disabled={busy || !emailValid}
      >
        {busy ? (
          <>
            <Loader2 className="size-4 animate-spin" /> Unlocking…
          </>
        ) : (
          <>
            <Lock className="size-4" /> Unlock my full results
          </>
        )}
      </Button>
      {err && <p className="mt-2 text-center text-sm text-destructive">{err}</p>}
      <div className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs font-medium text-success">
        <ShieldCheck className="size-3.5" /> 7-day refund promise. Contact details in our Terms.
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        One payment · no automatic renewal
        <br />
        By unlocking you agree to the{" "}
        <Link href="/terms" className="underline underline-offset-2 hover:text-foreground">
          Terms
        </Link>{" "}
        ·{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
          Privacy
        </Link>
      </p>
    </div>
  );
}
