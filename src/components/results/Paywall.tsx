"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accountPath } from "@/lib/reportReturn";
import { PRICE_LABEL, PLUS_LABEL } from "@/lib/pricing";
import { loadRunLocal } from "@/lib/run";
import { LOCATION_COUNT } from "@/data/locations";
import { logEvent, track } from "@/lib/analytics";
import { Check, Loader2, Lock, ShieldCheck } from "lucide-react";

const includesFor = (count: number) => [
  "The name of your #1 place, revealed",
  "Your move plan — the steps to actually get there",
  `The full ranking of ${count} places`,
  "Reasons and trade-offs for your top matches",
  "A downloadable copy of your ranking",
];

// A visible price is distinct from the offer mounting below the fold.
// Report each price at most once per mount. Never block rendering on tracking.
function OfferPrice({ recurring, runId }: { recurring: boolean; runId: string }) {
  const price = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = price.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    let active = true;
    const observer = new IntersectionObserver(entries => {
      const last = entries[entries.length - 1];
      if (!active || document.visibilityState !== "visible" || !last?.isIntersecting ||
          last.intersectionRatio < 0.5 || !last.intersectionRect.width || !last.intersectionRect.height) return;
      logEvent(recurring ? "plus_price_visible" : "report_price_visible", { runId });
      stop();
    }, { threshold: 0.5 });
    function observeVisiblePage() {
      observer.disconnect();
      if (active && document.visibilityState === "visible" && node) observer.observe(node);
    }
    function stop() {
      active = false;
      observer.disconnect();
      document.removeEventListener("visibilitychange", observeVisiblePage);
    }
    document.addEventListener("visibilitychange", observeVisiblePage);
    observeVisiblePage();
    return stop;
  }, [recurring, runId]);
  return <span ref={price}>{recurring?PLUS_LABEL:PRICE_LABEL} <span className="text-xs font-normal">{recurring?"/ month":"once"}</span></span>;
}

export function Paywall({
  count = LOCATION_COUNT,
  plusAvailable,
  runId,
  onUnlocked,
}: {
  count?: number;
  plusAvailable: boolean;
  runId: string;
  onUnlocked: () => void;
}) {
  const [monthly, setMonthly] = useState(false);
  const plus = monthly && plusAvailable;
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  // Preserve the historical mount count separately from price visibility.
  useEffect(() => {
    logEvent("paywall_view", { runId });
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

      <h2 className="relative mb-4 text-2xl font-medium tracking-tight">Reveal your #1 place</h2>
      <fieldset className="relative mb-5 grid gap-2" disabled={busy}>
        <legend className="sr-only">Choose how to unlock your results</legend>
        {(plusAvailable ? [false,true] : [false]).map(recurring =>
          <label key={String(recurring)} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${plus===recurring?"border-teal-300 bg-teal-300/10":"border-white/20 bg-white/[.03]"}`}>
            <input type="radio" name="access" className="mt-1 size-4 shrink-0 accent-teal-300"
              checked={plus===recurring} onChange={() => {setMonthly(recurring);setErr(null);}}/>
            <span className="grid min-w-0 flex-1 gap-1">
              <span className="flex flex-wrap items-baseline justify-between gap-x-2 font-semibold">
                <span>{recurring?"Plus":"Keep this report"}</span>
                <OfferPrice recurring={recurring} runId={runId} />
              </span>
              <span className="text-sm text-white/75">{recurring
                ?"Full results for every quiz, saved places and monthly ideas while subscribed."
                :"Permanent access to this ranking. No subscription."}</span>
            </span>
          </label>)}
      </fieldset>

      <ul className="mb-5 flex flex-col gap-2">
        {includesFor(count).map((item) => (
          <li key={item} className="flex items-start gap-2 text-sm">
            <Check className="mt-0.5 size-4 shrink-0 text-success" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <Link href="/login" className="mb-4 block text-sm underline">Already paid? Find my results</Link>
      {plus ? <>
        <Button asChild variant="gradient" size="lg" className="w-full">
          <Link href={accountPath(false,runId)+"#billing"} onClick={()=>logEvent("membership_yes",{runId})}>Continue with Plus · {PLUS_LABEL}/mo</Link>
        </Button>
        <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">
          Sign in by email to review your subscription. Renews monthly until you cancel in Account. Access ends after the paid period. USD plus applicable tax. <Link href="/terms" className="underline">Terms</Link>
        </p>
      </> : <>

      <Input
        type="email"
        inputMode="email"
        placeholder="Email for your receipt"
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
        One payment · USD plus applicable tax · no automatic renewal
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
      </>}
    </div>
  );
}
