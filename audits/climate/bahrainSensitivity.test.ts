import { expect, it } from "vitest";
import { LOCATIONS } from "../../src/data/locations";
import { scoreLocations } from "../../src/lib/scoring";
import type { OnboardingData } from "../../src/types/onboarding";
import evidence from "./bahrain-bahrain.json";

// A controlled data-substitution experiment, not a relevance benchmark.
it("measures Bahrain seasonal-mean sensitivity without changing the source dataset", () => {
  const original = JSON.stringify(LOCATIONS);
  const candidate = LOCATIONS.map(place => place.id === evidence.location_id ? {
    ...place,
    avg_temp_summer: evidence.derived_three_month_means.JJA,
    avg_temp_winter: evidence.derived_three_month_means.DJF,
  } : place);
  const profiles: Record<string, OnboardingData> = {
    tropical: { preferredClimate: "tropical" },
    mediterranean: { preferredClimate: "mediterranean" },
    temperate: { preferredClimate: "temperate" },
    cold: { preferredClimate: "cold" },
    remoteOnly: { workStyle: "remote" },
  };
  const rows = Object.entries(profiles).map(([profile, inputs]) => {
    const summarize = (locations: typeof LOCATIONS) => {
      const ranked = scoreLocations(locations, inputs);
      const place = ranked.find(match => match.location.id === evidence.location_id)!;
      return { score: place.totalScore, rank: place.rank, topFive: ranked.slice(0, 5).map(match => match.location.id) };
    };
    return { profile, before: summarize(LOCATIONS), proposed: summarize(candidate) };
  });
  expect(rows.find(row => row.profile === "remoteOnly")!.before).toEqual(rows.find(row => row.profile === "remoteOnly")!.proposed);
  expect(JSON.stringify(LOCATIONS)).toBe(original);
  console.log("BAHRAIN_SENSITIVITY_JSON=" + JSON.stringify({ datasetApplied: false, source: evidence.source_url, rows }));
});
