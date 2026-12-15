"use client";

import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { RankedPlace } from "@/lib/run";
import type { AnnualCircuit } from "@/lib/circuitGenerator";
import { getMonthAbbrev } from "@/lib/circuitGenerator";
import { PlanMatches } from "./PlanMatches";
import { MovePlan } from "./MovePlan";
import { PlacePhoto } from "@/components/places/PlacePhoto";
import { PlaceProfile } from "@/components/places/PlaceProfile";
import { LOCATIONS } from "@/data/locations";
import Link from "next/link";
import { Check, Trophy, Coins, Plane, Globe2, ChevronDown } from "lucide-react";

export function PaidReveal({ runId, ranking, circuit }: { runId: string; ranking: RankedPlace[]; circuit: AnnualCircuit | null }) {
  const top = ranking[0];
  const hero = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hero.current || !window.IntersectionObserver) return;
    let visible = false;
    let reported = false;
    function report() {
      if (!visible || reported || document.visibilityState !== "visible") return;
      reported = true;
      void fetch(`/api/result/${runId}/displayed`, { method: "POST", keepalive: true }).catch(() => {});
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      report();
    });
    observer.observe(hero.current);
    document.addEventListener("visibilitychange", report);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", report);
    };
  }, [runId]);
  return (
    <div className="flex flex-col gap-5">
      <div ref={hero}><TopMatchHero place={top} /></div>
      <PlanMatches ranking={ranking} />
      <MovePlan place={top} />
      <TaxDeepDive place={top} />
      {circuit && circuit.stops.length > 0 && <CircuitSection circuit={circuit} />}
      <FullRanking ranking={ranking} />
    </div>
  );
}

function TopMatchHero({ place }: { place: RankedPlace }) {
  const loc = LOCATIONS.find((l) => l.id === place.id);
  return (
    <div className="animate-fade-up overflow-hidden rounded-2xl border border-primary/30">
      {/* Photo hero */}
      <div className="relative">
        <PlacePhoto location={loc} rounded="rounded-none" className="h-56 w-full" w={640} priority scrim />
        <div className="absolute inset-x-0 bottom-0 p-5">
          <Badge variant="primary" className="mb-2 w-fit">
            <Trophy className="size-3" /> Your #1 match
          </Badge>
          <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-white drop-shadow sm:text-4xl">
            {place.name}
          </h2>
          <p className="text-sm text-white/80">
            {place.region ? `${place.region} · ` : ""}
            {place.country}
          </p>
        </div>
        <div className="glass-dark absolute right-4 top-4 rounded-2xl px-4 py-2.5 text-center">
          <div className="text-3xl font-light tabular-nums leading-none tracking-tight text-white">
            {place.totalScore}
          </div>
          <div className="mt-1 text-[9px] font-medium uppercase tracking-[0.2em] text-white/70">match</div>
        </div>
      </div>

      <div className="bg-card p-5">
        {place.reasons.length > 0 && (
          <ul className="flex flex-col gap-2">
            {place.reasons.map((r) => (
              <li key={r} className="flex items-start gap-2 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        )}
        {place.tradeoffs.length > 0 && (
          <p className="mt-4 text-xs text-muted-foreground">
            <span className="font-semibold">Worth knowing:</span> {place.tradeoffs.join(" · ")}
          </p>
        )}
        {loc && (
          <div className="mt-5 border-t border-border pt-5">
            <PlaceProfile location={loc} />
          </div>
        )}
        {loc && (
          <Link
            href={`/places/${loc.id}`}
            className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Full {place.name} guide →
          </Link>
        )}
      </div>
    </div>
  );
}

function TaxDeepDive({ place }: { place: RankedPlace }) {
  const loc = LOCATIONS.find((l) => l.id === place.id);
  if (!loc) return null;
  const rows = [
    { label: "Personal income tax", value: fmtPct(loc.personal_income_tax_rate) },
    { label: "Corporate tax", value: fmtPct(loc.corporate_tax_rate) },
    { label: "Capital gains tax", value: fmtPct(loc.capital_gains_tax_rate) },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Coins className="size-4 text-accent" /> Tax deep-dive — {place.name}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-2">
          {rows.map((r) => (
            <div key={r.label} className="rounded-lg bg-muted/50 p-3 text-center">
              <div className="text-lg font-bold tabular-nums">{r.value}</div>
              <div className="text-[11px] text-muted-foreground">{r.label}</div>
            </div>
          ))}
        </div>
        {loc.tax_notes && <p className="mt-3 text-sm text-muted-foreground">{loc.tax_notes}</p>}
      </CardContent>
    </Card>
  );
}

export function CircuitSection({ circuit }: { circuit: AnnualCircuit }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Plane className="size-4 text-secondary" /> Your annual circuit
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {circuit.stops.length} stops · {circuit.totalCountries} countries · suggested stops based on your preferences and seasonal estimates.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {circuit.stops.map((s, i) => (
          <div key={i} className="flex gap-3 rounded-lg border border-border bg-surface p-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary/15 text-sm font-bold text-secondary">
              {getMonthAbbrev(s.months[0])}
            </div>
            <div className="min-w-0">
              <div className="font-semibold">
                {s.location.name}
                <span className="ml-2 text-xs font-normal text-muted-foreground">{s.location.country}</span>
              </div>
              <div className="text-xs text-muted-foreground">
                {getMonthAbbrev(s.months[0])}–{getMonthAbbrev(s.months[s.months.length - 1])}
              </div>
              {s.reasons.map(reason => <p key={reason} className="mt-1 text-xs text-muted-foreground">{reason}</p>)}
              {(s.tradeoffs ?? []).map(tradeoff => (
                <p key={tradeoff} className="mt-1 text-xs text-foreground">Tradeoff: {tradeoff}</p>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function FullRanking({ ranking }: { ranking: RankedPlace[] }) {
  // Start tight — the page above is already dense. Top 10 tells the story; the rest expands.
  const [limit, setLimit] = useState(10);
  const shown = ranking.slice(0, limit);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Globe2 className="size-4 text-primary" /> Full ranking — all {ranking.length} places
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Ranked by fit, with similarity to places you&apos;ve loved breaking ties. Scores reflect
          your stated priorities.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-1.5">
        {shown.map((p) => {
          const loc = LOCATIONS.find((l) => l.id === p.id);
          return (
            <Link
              key={p.id}
              href={`/places/${p.id}`}
              className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/40"
            >
              <span className="w-6 shrink-0 text-right text-sm font-semibold tabular-nums text-muted-foreground">
                {p.rank}
              </span>
              <PlacePhoto location={loc} className="size-9 shrink-0" rounded="rounded-md" w={72} />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{p.name}</span>
                <span className="ml-2 text-xs text-muted-foreground">{p.country}</span>
              </span>
              <span className="shrink-0 text-sm font-bold tabular-nums">{p.totalScore}</span>
            </Link>
          );
        })}
        {limit < ranking.length && (
          <button
            onClick={() => setLimit((l) => (l === 10 ? 50 : l + 100))}
            className="mt-2 flex items-center justify-center gap-1 rounded-lg border border-border py-2 text-sm font-medium text-muted-foreground hover:bg-muted/40"
          >
            Show {limit === 10 ? "top 50" : "more"} <ChevronDown className="size-4" />
          </button>
        )}
      </CardContent>
    </Card>
  );
}

function fmtPct(v: number | null): string {
  if (v === null || v === undefined) return "—";
  return v === 0 ? "0%" : `${v}%`;
}
