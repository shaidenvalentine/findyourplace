import { expect, it } from "vitest";
import { DEEP_QUIZ } from "./quiz";
import { rankLocationsV2 } from "./match/engine";
import { LOCATIONS } from "@/data/locations";

it("does not ask routine or family distance without supporting data", () => {
  const fields = DEEP_QUIZ.map(q => q.key);
  expect(fields).not.toContain("dailyRoutine");
  expect(fields).not.toContain("familyProximity");
});

it("legacy family-distance answers cannot inject an unrelated community preference", () => {
  const base = { budgetRange: "mid-range", preferredClimate: "temperate" };
  const expected = rankLocationsV2(LOCATIONS, base).map(r => [r.location.id, r.displayScore]);
  for (const familyProximity of ["close", "flexible", "far"]) {
    const actual = rankLocationsV2(LOCATIONS, { ...base, familyProximity }).map(r => [r.location.id, r.displayScore]);
    expect(actual).toEqual(expected);
  }
});

it("does not ask for an industry when there is no industry-specific location data", () => {
  expect(DEEP_QUIZ.map(q => q.key)).not.toContain("industries");
});

it("legacy industry answers cannot substitute a startup preference", () => {
  const base = { budgetRange: "mid-range", preferredClimate: "temperate" };
  const expected = rankLocationsV2(LOCATIONS, base).map(r => [r.location.id, r.displayScore]);
  for (const industry of ["tech", "creative", "finance", "other"]) {
    expect(rankLocationsV2(LOCATIONS, { ...base, industries: [industry] }).map(r => [r.location.id, r.displayScore])).toEqual(expected);
  }
});
