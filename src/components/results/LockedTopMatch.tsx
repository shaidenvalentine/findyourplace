"use client";

import { useState } from "react";
import type { FreeRun } from "@/lib/run";
import { ScoreRing } from "./ScoreRing";
import { formatMoney } from "@/lib/tax";
import { Lock, Globe2, TrendingUp, ChevronDown, ArrowDown, Check, Scale } from "lucide-react";

export function LockedTopMatch({
  preview,
  score,
  continent,
  region,
  currentScore,
  annualTaxSavings,
}: {
  preview?: FreeRun["topTease"]["preview"];
  score: number;
  /** Kept for old cached callers. Never present this as a probability. */
  confidence?: number;
  continent: string;
  region: string | null;
  currentScore?: number;
  fitDelta?: number;
  annualTaxSavings?: number | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const locationHint = [continent, region].filter((v, i, a) => v && a.indexOf(v) === i).join(" · ");
  const fitDelta = typeof currentScore === "number" && Number.isFinite(currentScore)
    ? score - currentScore
    : undefined;
  const hasFitGain = typeof fitDelta === "number" && fitDelta > 0;
  const hasTax = typeof annualTaxSavings === "number" && annualTaxSavings > 0;

  return (
    <div className="hero-stage animate-fade-up relative overflow-hidden rounded-2xl p-6 text-center text-white shadow-[0_24px_64px_hsl(210_40%_16%/0.28)]">
      {/* soft top highlight so the dark surface reads as lit glass, not a flat fill */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_50%_at_30%_0%,hsl(0_0%_100%/0.10),transparent_60%)]" />

      <div className="relative">
        <div className="mb-5 flex items-center justify-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/80 backdrop-blur-sm">
            <span className="size-1.5 rounded-full bg-accent" /> Your #1 match
          </span>

        </div>

        <div className="mx-auto w-fit">
          <ScoreRing score={score} size={150} label="match" tone="dark" />
        </div>

        <button
          type="button"
          className="group mx-auto mt-5 block w-full max-w-sm cursor-pointer rounded-2xl border border-white/15 bg-white/[.07] p-4 transition hover:border-accent/60 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-accent"
          aria-expanded={expanded}
          aria-controls="match-breakdown"
          onClick={() => setExpanded(open => !open)}
        >
          <span className="relative flex h-12 items-center justify-center">
            <span className="select-none text-2xl tracking-widest text-white/70 blur-md" aria-hidden>███████</span>
            <span className="absolute grid size-10 place-items-center rounded-full bg-white text-background shadow-lg transition-transform group-hover:scale-105">
              <Lock className="size-5" />
            </span>
          </span>
          <span className="mt-2 flex items-center justify-center gap-1.5 text-sm text-white/80">
            <Globe2 className="size-4" />{locationHint}
          </span>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent">
            {expanded ? "Hide details" : "Explore this match"}
            <ChevronDown className={expanded ? "size-4 rotate-180" : "size-4"} />
          </span>
        </button>
        <div id="match-breakdown" hidden={!expanded} className="mx-auto mt-5 max-w-sm text-left">
          {preview && <>
            <h3 className="text-base font-medium">How this place fits your answers</h3>
            {preview.dimensions.map(({ label, score }) => (
              <div key={label} className="mt-3">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-white/80">{label}</span><span className="tabular-nums">{score}/100</span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-accent" style={{ width: score + "%" }} />
                </div>
              </div>
            ))}
            <p className="mt-4 text-xs leading-relaxed text-white/60">Your overall score weights your priorities and adjusts for conflicts. It isn’t a probability.</p>
          </>}
          <a href="#unlock-offer" className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-3 text-sm font-medium text-background">
            See how to unlock the name <ArrowDown size={15} />
          </a>
        </div>

        {/* Dollarized / quantified gap — the cost of NOT knowing */}
        {(hasFitGain || hasTax) && (
          <div className="mx-auto mt-5 flex max-w-xs flex-wrap items-center justify-center gap-2">
            {hasFitGain && (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-sm font-medium text-accent backdrop-blur-sm">
                <TrendingUp className="size-3.5" /> +{fitDelta} fit vs your {currentScore}
              </span>
            )}
            {hasTax && (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-sm font-medium text-white/85 backdrop-blur-sm">
                ≈ {formatMoney(annualTaxSavings!)}/yr in tax alone
              </span>
            )}
          </div>
        )}

        <p className="mx-auto mt-5 max-w-sm text-sm text-white/65">
          The first place in your saved ranking scored{" "}
          <span className="font-semibold text-white">{score}/100</span>
          {hasFitGain ? (
            <>
              , a <span className="font-semibold text-white">+{fitDelta}-point</span> jump over
              where you live now.
            </>
          ) : fitDelta === 0 ? (
            <> — matching where you live now, point for point.</>
          ) : typeof fitDelta === "number" && fitDelta < 0 ? (
            <> — {Math.abs(fitDelta)} points below your current city on this score.</>
          ) : (
            <>.</>
          )}{" "}
          The name is part of the full ranking.
        </p>
        {preview && <section className="mx-auto mt-6 max-w-sm border-t border-white/15 pt-5 text-left">
          <h3 className="text-lg font-medium tracking-tight">Life in your top match</h3>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {preview.monthlyBudget !== null && <div>
              <dt className="text-xs text-white/65">Monthly estimate</dt>
              <dd className="mt-1 text-lg tabular-nums">${preview.monthlyBudget.toLocaleString("en-US")} <span className="text-xs text-white/65">USD</span></dd>
            </div>}
            {preview.winter !== null && preview.summer !== null && <div>
              <dt className="text-xs text-white/65">Winter / summer</dt>
              <dd className="mt-1 text-lg tabular-nums">{preview.winter}° / {preview.summer}°C</dd>
            </div>}
          </dl>
          {preview.strengths.map(reason => <p className="mt-4 flex gap-2 text-sm leading-relaxed text-white/90" key={reason}>
            <Check className="mt-1 size-4 shrink-0 text-accent" />{reason}
          </p>)}
          {preview.tradeoffs.length > 0 && <h4 className="mt-5 text-sm font-medium text-amber-200">What to weigh up</h4>}
          {preview.tradeoffs.map(reason => <p className="mt-2 flex gap-2 text-sm leading-relaxed text-white/80" key={reason}>
            <Scale className="mt-1 size-4 shrink-0 text-amber-200" />{reason}
          </p>)}
          <p className="mt-4 text-xs leading-relaxed text-white/55">Costs and temperatures are rough estimates. Check local prices and seasonal conditions before planning a move.</p>
        </section>}
      </div>
    </div>
  );
}
