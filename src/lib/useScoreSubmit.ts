"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveRunLocal, type FreeRun } from "@/lib/run";
import { track } from "@/lib/analytics";
import type { OnboardingData } from "@/types/onboarding";
import type { RunSource } from "@/lib/run";

/** Submits inputs to the authoritative scoring endpoint, caches the run, and routes to results. */
export function useScoreSubmit() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const [ready, setReady] = useState(false);
  const [duration, setDuration] = useState(10000);
  const reveal = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
    reveal.current = null;
  }, []);

  async function submit(inputs: OnboardingData, source: RunSource) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const start = performance.now();
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 10000;
    setDuration(delay);
    setReady(false);
    setSubmitting(true);
    setError(null);
    const deadline = window.setTimeout(() => controller.abort(), 30000);

    let runId: string;
    let free: FreeRun;
    try {
      const res = await fetch("/api/score", {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inputs, source }),
      });
      if (res.status === 422) {
        const body = await res.json();
        if (active.current !== controller) return;
        active.current = null;
        setError(typeof body.error === "string" ? body.error : "Please check your preferences and try again.");
        setSubmitting(false);
        return;
      }
      if (!res.ok) throw new Error(`http_${res.status}`);
      ({ runId, free } = (await res.json()) as { runId: string; free: FreeRun });
      const score = free?.topTease?.score;
      if (!runId || free?.runId !== runId || !Number.isInteger(score) || score < 0 || score > 100) {
        throw new Error("Invalid score response");
      }
    } catch {
      if (active.current !== controller) return;
      active.current = null;
      // Only a failed/rejected score should trap the user here. Once the run exists we
      // always navigate — see below.
      setError("We couldn’t load your matches. Your answers are still here. Please try again.");
      setSubmitting(false);
      return;
    } finally {
      window.clearTimeout(deadline);
    }
    if (active.current !== controller) return;

    // The run now exists server-side. Caching + analytics are best-effort — never let
    // them strand the user on a spinner after a successful score.
    try {
      saveRunLocal(free);
    } catch {
      /* ignore quota / private mode */
    }
    try {
      track("quiz_complete", { runId }); // Meta "Lead" — the key pre-purchase optimization event
    } catch {
      /* analytics must never block navigation */
    }

    // Keep this tab's quiz answers after scoring, too. Browser Back from results
    // must restore the completed quiz so the visitor can review or edit it.

    const path = `/results/${runId}`;
    const remaining = delay - (performance.now() - start);
    if (remaining > 0) {
      const timer = window.setTimeout(() => reveal.current?.(), remaining);
      controller.signal.addEventListener("abort", () => window.clearTimeout(timer), { once: true });
      reveal.current = () => {
        window.clearTimeout(timer);
        reveal.current = null;
        router.push(path);
      };
      setReady(true);
      router.prefetch(path);
    } else {
      router.push(path);
    }
  }

  return { submit, submitting, error, transition: { ready, duration, onReveal: () => reveal.current?.() } };
}
