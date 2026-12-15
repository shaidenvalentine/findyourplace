import { describe, it, expect } from "vitest";
import { scoreLocations, scoreCurrentCity } from "@/lib/scoring";
import { LOCATIONS } from "@/data/locations";
import type { OnboardingData } from "@/types/onboarding";

/**
 * Property-style invariant sweep over randomized (but seeded — fully deterministic)
 * profiles. The characterization snapshots in scoring.test.ts lock exact outputs for
 * fixed profiles; this file locks the STRUCTURAL guarantees every profile must satisfy:
 *
 *  1. Ranks are contiguous 1..N.
 *  2. Each displayed score equals that city's own fit, independent of list position.
 *  3. Every displayed score lives in the display band [0, 100].
 *  4. The current-city composite is the weighted average of its six displayed
 *     dimension tiles (the tiles partition all 10 categories with the user's own
 *     weights and share the affine display transform) — so, absent an explicit
 *     deal-breaker penalty, the ring provably sits inside the tiles' span.
 *  5. Scoring is a pure function: same inputs, same outputs.
 */

import { displayFit } from "./engine";
it("preserves fit without inflating or compressing high scores", () => {
  for (let score = 0; score <= 100; score++) expect(displayFit(score)).toBe(score);
  expect(displayFit(81.6)).toBe(82);
});

// Deterministic PRNG (mulberry32) — the sweep must never flake.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomProfile(rnd: () => number): OnboardingData {
  const pick = <T,>(arr: (T | undefined)[]): T | undefined => arr[Math.floor(rnd() * arr.length)];
  const maybe = <T,>(v: T): T | undefined => (rnd() < 0.7 ? v : undefined);

  const p: OnboardingData = {
    currentCity: pick(["Bali", "London", "Lisbon", "Chengdu", "New York", "Cape Town", "unknown"]),
    lifestyleMode: pick(["rooted", "nomadic", undefined]),
    preferredClimate: pick(["tropical", "mediterranean", "temperate", "cold", undefined]),
    beachMountain: pick(["beach", "mountains", "either", undefined]),
    budgetRange: pick(["budget", "mid-range", "luxury", undefined]),
    workStyle: pick(["remote", "hybrid", "local", undefined]),
    taxSensitivity: pick(["very-sensitive", "somewhat", "not-sensitive", undefined]),
    safetyPriority: pick(["top-priority", "important", "flexible", undefined]),
    wellnessImportance: pick(["high", "medium", "low", undefined]),
    airportImportance: pick(["essential", "important", "flexible", undefined]),
    cultureTolerance: pick(["important", "somewhat", "not-important", undefined]),
    noiseTolerance: pick(["high", "medium", "low", undefined]),
    peopleDensity: pick(["dense", "mid", "spacious", undefined]),
    outdoorUrban: pick(["urban", "balanced", "outdoor", undefined]),
    riskTolerance: pick(["high", "medium", "low", undefined]),
    communityVibes: maybe(["digital-nomad", "expat"]),
    industries: maybe(["tech"]),
    mustHaves: maybe(["beach", "affordable"]),
    dealBreakers: maybe(["high-crime"]),
    lovedPlaces: rnd() < 0.5 ? [pick(["Bali", "Lisbon", "Mexico City", "Tokyo", "Tbilisi"])!] : undefined,
  };
  return p;
}

const rnd = mulberry32(20260703);
const PROFILES = Array.from({ length: 12 }, () => randomProfile(rnd));

describe("engine invariants (seeded profile sweep)", () => {
  it("does not flatten scores or override affordability for a loved expensive city", () => {
    const p: OnboardingData = {
      mustHaves: ["affordable"], budgetRange: "budget", lovedPlaces: ["Bali", "Miami"],
      workStyle: "remote", gymCulture: "important", outdoorUrban: "urban",
      beachMountain: "beach", lifestyleMode: "rooted", communityVibes: ["expat"],
      noiseTolerance: "medium", safetyPriority: "flexible", taxSensitivity: "somewhat",
      preferredClimate: "mediterranean", airportImportance: "essential",
      healthcarePriority: "essential", wellnessImportance: "high",
    };
    const results = scoreLocations(LOCATIONS, p);
    const miami = results.find(r => r.location.name === "Miami")!;
    const bali = results.find(r => r.location.name === "Bali")!;
    expect(bali.totalScore).toBe(scoreCurrentCity("Bali", LOCATIONS, p).score);
    expect(bali.totalScore).toBeGreaterThan(miami.totalScore);
    expect(bali.rank).toBeLessThan(miami.rank);
    expect(new Set(results.slice(0, 10).map(r => r.totalScore)).size).toBeGreaterThan(1);
  });
  it("ranking is contiguous and each displayed score is the city's own fit", () => {
    for (const p of PROFILES) {
      const results = scoreLocations(LOCATIONS, p);
      expect(results.length).toBe(LOCATIONS.length);
      results.forEach((r, i) => expect(r.rank).toBe(i + 1));
      for (let i = 0; i < results.length; i++) {
        expect(results[i].totalScore).toBeGreaterThanOrEqual(0);
        expect(results[i].totalScore).toBeLessThanOrEqual(100);
        expect(results[i].totalScore).toBe(scoreCurrentCity(results[i].location.name, LOCATIONS, p).score);
        if (i > 0) expect(results[i - 1].totalScore).toBeGreaterThanOrEqual(results[i].totalScore);
      }
    }
  });

  it("current-city composite sits inside the span of its displayed dimensions", () => {
    for (const p of PROFILES) {
      const fit = scoreCurrentCity(p.currentCity || "unknown", LOCATIONS, p);
      const tiles = fit.categoryScores.map((c) => c.score);
      expect(tiles.length).toBe(6);
      for (const t of tiles) {
        expect(t).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThanOrEqual(100);
      }
      // The ring is the weighted average of the tiles: never above the best tile, and
      // never below the worst unless an explicit deal-breaker penalty applies (±1 rounding).
      expect(fit.score).toBeLessThanOrEqual(Math.max(...tiles) + 1);
      if (!fit.constraintPenalty) {
        expect(fit.score).toBeGreaterThanOrEqual(Math.min(...tiles) - 1);
      }
    }
  });

  it("scoring is a pure function of its inputs", () => {
    for (const p of PROFILES.slice(0, 3)) {
      const a = scoreLocations(LOCATIONS, p).map((r) => [r.location.id, r.totalScore, r.rank]);
      const b = scoreLocations(LOCATIONS, p).map((r) => [r.location.id, r.totalScore, r.rank]);
      expect(a).toEqual(b);
      const fa = scoreCurrentCity(p.currentCity || "unknown", LOCATIONS, p);
      const fb = scoreCurrentCity(p.currentCity || "unknown", LOCATIONS, p);
      expect(fa).toEqual(fb);
    }
  });

  it("loved places do not override higher fit or change any city's fit score", () => {
    const p: OnboardingData = {
      currentCity: "Bali",
      lifestyleMode: "nomadic",
      beachMountain: "beach",
      preferredClimate: "tropical",
      workStyle: "remote",
      budgetRange: "mid-range",
      taxSensitivity: "somewhat",
      wellnessImportance: "high",
      communityVibes: ["digital-nomad"],
      mustHaves: ["beach", "nature"],
      lovedPlaces: ["Bali"],
    };
    const results = scoreLocations(LOCATIONS, p);
    expect(results[0].totalScore).toBe(Math.max(...results.map(r => r.totalScore)));
    for (let i = 0; i < results.length; i++) {
      expect(results[i].totalScore).toBe(scoreCurrentCity(results[i].location.name, LOCATIONS, p).score);
    }
  });
});
