import type { MatchResult, CurrentCityScore } from "@/lib/scoring";
import { displayFit } from "@/lib/match/engine";
import type { AnnualCircuit } from "@/lib/circuitGenerator";
import type { LifeChange } from "@/lib/lifeChange";
import type { TaxComparison } from "@/lib/tax";
import type { OnboardingData } from "@/types/onboarding";

/** How the run was created — used for analytics/attribution, never for gating. */
export type RunSource = "quiz" | "ai-profile" | "words";

/** A fully scored run. The FREE surface uses everything except the locked fields. */
export interface ScoredRun {
  runId: string;
  /** Missing on legacy results: never infer a version or silently re-score them. */
  scoringVersion?: string;
  createdAt: number;
  currentCity: string;
  inputs: OnboardingData;
  source: RunSource;
  /** Creator who referred this run (attribution cookie). Set when run is created. */
  creatorId?: string | null;
  personality: PersonalityRead;
  currentCityFit: CurrentCityScore;
  /** Category bars for the user's profile (averaged across the top matches). */
  categoryAverages: { label: string; score: number }[];
  /** Current city vs #1 match — the free "how your life could change" comparison. */
  lifeChange: LifeChange;
  /** 0–100 match confidence; climbs as the user answers the deeper quiz. */
  confidence: number;
  /** Tax-savings estimate vs the #1 match (rates + savings only — no place name). */
  taxComparison: TaxComparison | null;
  /** The locked #1 tease — shape of the answer, never the name (free surface). */
  topTease: {
    score: number;
    continent: string;
    region: string | null;
    preview?: {
      monthlyBudget: number | null;
      winter: number | null;
      summer: number | null;
      strengths: string[];
      tradeoffs: string[];
      dimensions: { label: string; score: number }[];
    };
  };
  /** Full ranking — gated. The results page only sends this to unlocked clients. */
  ranking: RankedPlace[];
  circuit: AnnualCircuit | null;
  topCount: number;
}

export interface RankedPlace {
  rank: number;
  id: string;
  name: string;
  country: string;
  continent: string;
  region: string | null;
  totalScore: number;
  reasons: string[];
  tradeoffs: string[];
  categoryScores: { category: string; label: string; score: number }[];
}

export interface PersonalityRead {
  archetype: string;
  blurb: string;
  traits: string[];
}

/**
 * The FREE surface — safe to send to any client. It proves the engine is smart
 * (personality, category bars, current-city fit) and teases the #1 match's SHAPE
 * (score, continent, region) without ever naming it. The locked fields
 * (`ranking`, `circuit`, the #1 name) live only on the server until unlocked.
 */
export type FreeRun = Omit<ScoredRun, "ranking" | "circuit">;

export function toFreeRun(run: ScoredRun): FreeRun {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { ranking, circuit, ...free } = run;
  return free;
}

export function toRankedPlace(r: MatchResult): RankedPlace {
  return {
    rank: r.rank,
    id: r.location.id,
    name: r.location.name,
    country: r.location.country,
    continent: r.location.continent,
    region: r.location.region,
    // The DISPLAYED score uses the same honest formula as the current-city fit, so the
    // bucket breakdown and the headline number tell the same story. Rank order is still
    // based on the alignment-bonused score internally.
    totalScore: r.displayScore,
    reasons: r.reasons,
    tradeoffs: r.tradeoffs,
    // Display scale (same transform as every other user-visible fit number).
    categoryScores: r.categoryScores.map((c) => ({ category: c.category, label: c.label, score: displayFit(c.score) })),
  };
}

const STORAGE_PREFIX = "fyp:run:";

/** Caches the FREE surface client-side for instant results render (non-sensitive). */
export function saveRunLocal(run: FreeRun) {
  try {
    sessionStorage.setItem(STORAGE_PREFIX + run.runId, JSON.stringify(run));
  } catch {
    /* ignore quota / private mode */
  }
}

export function loadRunLocal(runId: string): FreeRun | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + runId);
    return raw ? (JSON.parse(raw) as FreeRun) : null;
  } catch {
    return null;
  }
}
