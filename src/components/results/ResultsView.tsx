"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { track, logEvent } from "@/lib/analytics";
import { CURRENCY } from "@/lib/pricing";
import type { FreeRun, RankedPlace } from "@/lib/run";
import type { AnnualCircuit } from "@/lib/circuitGenerator";
import { PersonalityProfile } from "./PersonalityProfile";
import { CategoryBars } from "./CategoryBars";
import { CurrentCityFitCard } from "./CurrentCityFitCard";
import { LifeChangeCompare } from "./LifeChangeCompare";
import { TaxProfile } from "./TaxProfile";
import { LockedTopMatch } from "./LockedTopMatch";
import { DeepenMatch } from "./DeepenMatch";
import { Paywall } from "./Paywall";
import dynamic from "next/dynamic";
import { assessedFitLabels } from "@/lib/match/engine";
import { Loader2, ArrowLeft } from "lucide-react";

// The paid tree (full ranking, move plan, tax deep-dive, circuit) is only rendered for
// unlocked runs — load it on demand so the ~90% who haven't bought don't download it.
const PaidReveal = dynamic(() => import("./PaidReveal").then((m) => m.PaidReveal), {
  loading: () => (
    <div className="grid place-items-center py-10">
      <Loader2 className="size-5 animate-spin text-primary" />
    </div>
  ),
});
import { ShareSlides } from "./ShareSlides";
import { RelocationToolkit } from "@/components/affiliates/RelocationToolkit";

type Locked = { ranking: RankedPlace[]; circuit: AnnualCircuit | null };

export function ResultsView({ runId, checkoutReturn }: { runId: string; checkoutReturn: boolean }) {
  const [free, setFree] = useState<FreeRun | null>(null);
  const [plusAvailable,setPlusAvailable]=useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [locked, setLocked] = useState<Locked | null>(null);
  const [loading, setLoading] = useState(true);
  const [readFailed, setReadFailed] = useState(false);
  const [amountCents, setAmountCents] = useState(0);
  const pending = useRef<AbortController | null>(null);
  // True while we're back from checkout (?unlocked=1) but the server hasn't seen the
  // provider's webhook yet — renders the "finishing your unlock" state, not the paywall.
  const [confirming, setConfirming] = useState(checkoutReturn);
  const [confirmationDelayed, setConfirmationDelayed] = useState(false);
  const purchaseFired = useRef(false);
  const viewFired = useRef(false);

  // First-party "results viewed" — the step between quiz_complete and paywall_view.
  useEffect(() => {
    if (viewFired.current) return;
    viewFired.current = true;
    logEvent("results_view", { runId });
  }, [runId]);

  // Fire the Purchase conversion exactly once, only on the post-checkout redirect
  // (?unlocked=1). The deterministic event_id dedups with the webhook's server CAPI copy.
  useEffect(() => {
    if (!unlocked || purchaseFired.current) return;
    const fresh = new URLSearchParams(window.location.search).get("unlocked") === "1";
    if (!fresh) return;
    purchaseFired.current = true;
    if (amountCents > 0) track("purchase", {
      value: amountCents / 100,
      currency: CURRENCY.toUpperCase(),
      eventId: `purchase_${runId}`,
      runId,
    });
    // Drop ?unlocked=1 so a manual refresh can't re-enter this branch (Meta's event_id
    // dedups anyway, but this keeps our own analytics clean and the URL shareable).
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("unlocked");
      window.history.replaceState({}, "", url.toString());
    } catch {
      /* ignore */
    }
  }, [amountCents, unlocked, runId]);

  const refresh = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`/api/result/${runId}`, {
        method: "POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({openReport:true}), cache: "no-store", signal: controller.signal,
      });
      if (!res.ok) throw new Error("Results unavailable");
      const data = await res.json();
      if (pending.current !== controller) return;
      if (data?.free?.runId !== runId || typeof data.unlocked !== "boolean" ||
          (data.unlocked && !data.locked?.ranking?.length)) throw new Error("Incomplete results");
      setReadFailed(false);
      setFree(data.free);
      setAmountCents(Number.isInteger(data.amountCents) ? data.amountCents : 0);
      setLocked(data.unlocked ? data.locked : null);
      setPlusAvailable(data.plusAvailable === true);
      setUnlocked(data.unlocked);
    } catch {
      if (pending.current === controller) setReadFailed(true);
    } finally {
      window.clearTimeout(timer);
      if (pending.current === controller) {
        pending.current = null;
        setLoading(false);
      }
    }
  }, [runId]);

  useEffect(() => {
    const initial = window.setTimeout(refresh, 0);
    return () => {
      window.clearTimeout(initial);
      pending.current?.abort();
      pending.current = null;
    };
  }, [refresh]);

  useEffect(() => {
    if (!confirming || unlocked) return;
    const poll = window.setInterval(() => {
      if (!pending.current) void refresh();
    }, 2500);
    const end = window.setTimeout(() => {
      setConfirmationDelayed(true);
      setConfirming(false);
    }, 15000);
    return () => {
      window.clearInterval(poll);
      window.clearTimeout(end);
    };
  }, [confirming, unlocked, refresh]);

  const retry = () => {
    if (confirmationDelayed) {
      setConfirmationDelayed(false);
      setConfirming(true);
    }
    setLoading(true);
    void refresh();
  };
  const waiting = !unlocked && (confirming || confirmationDelayed);
  if (waiting || readFailed) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 px-6 text-center">
        <Logo />
        <div role="status" className="rounded-3xl border border-border bg-card p-7">
          {confirming && <Loader2 className="mx-auto mb-4 size-6 animate-spin text-accent" />}
          <h1 className="text-2xl font-medium tracking-tight">
            {confirming ? "Checking your checkout" : waiting ? "Your unlock is delayed" : "We couldn’t load your results"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {waiting ? "We haven’t confirmed access yet. Please don’t check out again. Keep your receipt and this private link."
              : "Please retry this link. If you’ve already checked out, don’t pay again."}
          </p>
          {!confirming && <>
            <Button className="mt-5 w-full" disabled={loading} onClick={retry}>
              {loading ? "Checking…" : "Check again"}
            </Button>
            <Link className="block mt-4 text-accent underline" href="/login">Find results by email</Link>
            <p className="mt-4 text-sm text-muted-foreground">Still stuck? <Link className="text-accent underline" href="/support">Email support</Link> with your order number. Keep your results link private.</p>
          </>}
        </div>
      </main>
    );
  }

  if (loading && !free) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!free) {
    return (
      <div className="grid min-h-dvh place-items-center px-4 text-center">
        <div>
          <p className="text-lg font-semibold">We couldn&apos;t find that result.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            The link may be incomplete or from another device. It only takes a minute to get a fresh match.
          </p>
          <Button asChild variant="gradient" className="mt-4">
            <Link href="/start">Find my place</Link>
          </Button>
        </div>
      </div>
    );
  }

  const hasCurrentCity = Boolean(free.currentCity?.trim()) && !free.currentCityFit.estimated;

  const assessedLabels = assessedFitLabels(free.inputs);

  return (
    <main className="world-view world-alpine mx-auto w-full max-w-xl px-4 pb-20">
      <header className="flex h-14 items-center justify-between">
        <Link href="/" aria-label="Find Your Place — home">
          <Logo withWordmark={false} />
        </Link>
        <Link className="ml-auto mr-3 text-sm" href="/support">Email support</Link>
        <Link className="text-sm" href="/dashboard">Account</Link>
        <Button asChild variant="ghost" size="sm">
          <Link href="/start">
            <ArrowLeft className="size-4" /> Redo
          </Link>
        </Button>
      </header>

      <h1 className="animate-fade-up mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
        Your results are in.
      </h1>
      <p className="text-sm text-muted-foreground">
        Scores measure how closely each place fits your answers.
        {(free.topTieCount ?? 0) > 1 && <span className="mt-1 block">
          {free.topTieCount} places share your highest score. Compare their trade-offs before choosing a favorite.
        </span>}
        {Boolean(free.inputs.excludedPlaces?.length) && <span className="mt-1 block">
          Left out of your ranking — {free.inputs.excludedPlaces?.join(", ")}.
        </span>}
      </p>

      <div className="mt-5 flex flex-col gap-5">
        {unlocked && locked ? (
          <>
            <Button asChild variant="outline">
              <a href={`/api/result/${runId}/download`} download>Download my results (.txt)</a>
            </Button>
            <PaidReveal runId={runId} ranking={locked.ranking} circuit={locked.circuit} />
          </>
        ) : (
          <LockedTopMatch
              preview={free.topTease.preview}
              score={free.topTease.score}
              continent={free.topTease.continent}
              region={free.topTease.region}
              currentScore={hasCurrentCity ? free.lifeChange.currentScore : undefined}
              fitDelta={hasCurrentCity ? free.lifeChange.overallDelta : undefined}
              annualTaxSavings={free.taxComparison?.annualSavings ?? null}
            />
        )}
        <PersonalityProfile read={free.personality} />
        <CategoryBars items={free.categoryAverages.map(c => ({ ...c, assessed: assessedLabels.has(c.label) }))} title="Your category fit (top matches)" />
        {hasCurrentCity && <>
          <CurrentCityFitCard city={free.currentCity} fit={free.currentCityFit} assessedLabels={assessedLabels} />
          <LifeChangeCompare city={free.currentCity} lifeChange={{ ...free.lifeChange, categories: free.lifeChange.categories.filter(c => assessedLabels.has(c.label)) }} />
        </>}
        <TaxProfile free={free} onRefined={setFree} />

        {unlocked && locked ? (
          <RelocationToolkit run={free} />
        ) : (
          <>
            <DeepenMatch free={free} onRefined={setFree} />

            <div id="unlock-offer" className="scroll-mt-6" tabIndex={-1}>
              <Paywall plusAvailable={plusAvailable} count={free.topCount} runId={runId} onUnlocked={refresh} />
            </div>
          </>
        )}
      </div>
      <div className="relative left-1/2 mt-6 w-[min(56rem,calc(100vw-2rem))] -translate-x-1/2">
        <ShareSlides runId={runId} variant={unlocked && locked ? "reveal" : "teaser"} />
      </div>
    </main>
  );
}
