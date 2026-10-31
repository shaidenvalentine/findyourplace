import { expect, it } from "vitest";
import { LOCATIONS } from "../../src/data/locations";
import { scoreLocations } from "../../src/lib/scoring";
import { generateAnnualCircuit } from "../../src/lib/circuitGenerator";
import evidence from "./pokhara-nepal.json";
import type { OnboardingData } from "../../src/types/onboarding";

// Exploratory sensitivity analysis, NOT an independent relevance benchmark.
it("measures the proposed seasonal-mean substitution without mutating app data", () => {
  const before = JSON.stringify(LOCATIONS);
  const candidate = LOCATIONS.map(location => location.id === evidence.location_id ? {
    ...location,
    avg_temp_summer: evidence.derived_three_month_means.JJA,
    avg_temp_winter: evidence.derived_three_month_means.DJF,
  } : location);
  const profiles: Record<string, OnboardingData> = {
    coldMountains: { lifestyleMode: "nomadic", preferredClimate: "cold", beachMountain: "mountains", budgetRange: "mid-range", wellnessImportance: "high" },
    tropicalBudget: { lifestyleMode: "nomadic", preferredClimate: "tropical", budgetRange: "budget", workStyle: "remote" },
    temperate: { preferredClimate: "temperate" },
    remoteOnly: { workStyle: "remote" },
  };
  const summaries = Object.entries(profiles).map(([name, profile]) => {
    const summarize = (locations: typeof LOCATIONS) => {
      const ranked = scoreLocations(locations, profile);
      const place = ranked.find(match => match.location.id === evidence.location_id)!;
      return { pokhara: { rank: place.rank, score: place.totalScore }, topFive: ranked.slice(0, 5).map(match => match.location.id), circuit: generateAnnualCircuit(locations, profile)?.stops.map(stop => ({ id: stop.location.id, score: stop.seasonScore })) ?? null };
    };
    return { profile: name, before: summarize(LOCATIONS), proposed: summarize(candidate) };
  });
  expect(summaries.find(row => row.profile === "remoteOnly")!.proposed).toEqual(summaries.find(row => row.profile === "remoteOnly")!.before);
  expect(JSON.stringify(LOCATIONS)).toBe(before);
  console.log("SENSITIVITY_JSON=" + JSON.stringify({ datasetApplied: false, source: evidence.source_url, profiles: summaries }));
});
