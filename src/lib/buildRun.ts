import { scoreLocations, scoreCurrentCity } from "@/lib/scoring";
import { generateAnnualCircuit } from "@/lib/circuitGenerator";
import { LOCATIONS } from "@/data/locations";
import { buildPersonalityRead } from "@/lib/personality";
import { computeLifeChange } from "@/lib/lifeChange";
import { computeConfidence } from "@/lib/confidence";
import { computeTaxComparison } from "@/lib/tax";
import { toRankedPlace, type ScoredRun, type RunSource } from "@/lib/run";
import { assessedFitLabels, displayFit } from "@/lib/match/engine";
import type { OnboardingData } from "@/types/onboarding";

// Bump when ranking, circuit scoring, or dataset changes affect results.
// This identifies a computation, not a certification of matching accuracy.
export const SCORING_VERSION = "2026-12-14.1";

/**
 * Single source of truth for turning inputs into a fully ScoredRun. Used by /api/score
 * (fresh run) and /api/refine (re-score after the deeper quiz), so the two never drift.
 */
export function buildScoredRun(opts: {
  runId: string;
  createdAt: number;
  inputs: OnboardingData;
  source: RunSource;
}): ScoredRun {
  const { runId, createdAt, inputs, source } = opts;
  const currentCity = (inputs.currentCity ?? "").trim();

  const matches = scoreLocations(LOCATIONS, inputs);
  const top = matches[0];
  const assessed = assessedFitLabels(inputs);
  const dimensions = top.categoryScores.filter(c => assessed.has(c.label))
    .map(c => ({ label: c.label, score: displayFit(c.score) }))
    .sort((a, b) => b.score - a.score);
  const { monthly_budget_usd: monthly, avg_temp_winter: winter, avg_temp_summer: summer } = top.location;
  const currentCityFit = scoreCurrentCity(currentCity || "unknown", LOCATIONS, inputs);

  // One place, one number. When the #1 match IS the user's current city (the loved-place
  // boost makes this common for people who love where they live), every surface must show
  // the same honest fit — otherwise the free page compares the city to itself with two
  // different scores ("your fit jumps +9" while every category reads X → X).
  const alreadyHome = Boolean(currentCityFit.resolvedId && top.location.id === currentCityFit.resolvedId);
  if (alreadyHome) top.displayScore = currentCityFit.score;

  const circuit = generateAnnualCircuit(LOCATIONS, inputs);

  const topSlice = matches.slice(0, 10);
  const labels = top.categoryScores.map((c) => c.label);
  // Displayed next to spread() composites (rings, tease) — so they pass through the
  // same display transform. Raw category math is untouched.
  const categoryAverages = labels.map((label, i) => ({
    label,
    score: displayFit(topSlice.reduce((s, m) => s + (m.categoryScores[i]?.score ?? 0), 0) / topSlice.length),
  }));

  return {
    runId,
    scoringVersion: SCORING_VERSION,
    createdAt,
    currentCity,
    inputs,
    source,
    personality: buildPersonalityRead(inputs),
    currentCityFit,
    categoryAverages,
    // Comparison + tease use the HONEST displayScore (same formula as currentCityFit),
    // so the headline number is consistent with the bucket breakdown the user sees.
    // The internal ranking (top.totalScore) still uses the alignment bonus to pick #1.
    lifeChange: computeLifeChange(currentCityFit, top.categoryScores, top.displayScore, {
      alreadyHome,
      // In home mode, the story is "nowhere else beat where you are" — the closest
      // challenger is the best-scoring OTHER place.
      runnerUpScore: alreadyHome ? (matches[1]?.displayScore ?? null) : null,
    }),
    confidence: computeConfidence(inputs, matches),
    taxComparison: computeTaxComparison(inputs, top.location),
    topTease: {
      score: top.displayScore, continent: top.location.continent, region: top.location.region,
      preview: {
        monthlyBudget: monthly && Number.isFinite(monthly) && monthly > 0 ? monthly : null,
        winter: Number.isFinite(winter) ? winter : null,
        summer: Number.isFinite(summer) ? summer : null,
        strengths: top.reasons.filter(reason => !reason.startsWith("Dataset seasonal")).slice(0, 2),
        tradeoffs: top.tradeoffs.slice(0, 2),
        dimensions,
      },
    },
    ranking: matches.map(toRankedPlace),
    circuit,
    topCount: matches.length,
  };
}
