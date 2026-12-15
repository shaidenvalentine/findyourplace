import { describe, expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { rankLocationsV2, fitCategories, fitConstraints } from "./engine";
import { resolvePlace } from "./resolve";
import type { OnboardingData } from "@/types/onboarding";

const ranked = (profile: OnboardingData) => rankLocationsV2(LOCATIONS, profile)
  .map(r => ({ id: r.location.id, score: r.totalScore, display: r.displayScore }));

describe("matching evidence boundaries", () => {
  const requirements: OnboardingData = { mustHaves: ["safety", "beach", "affordable"], beachMountain: "mountains" };
  const ratings = (value: number | null) => ({
    ...LOCATIONS[0], safety_score: value, beach_access_score: value,
    mountain_access_score: value, cost_of_living_score: value,
  });
  it.each([null, -1, 101, NaN, Infinity, -Infinity])("does not turn absent or invalid ratings into local conflicts (%s)", value => {
    const place = ratings(value);
    const data = [place, { ...ratings(0), id: "neighbor" }];
    expect(fitConstraints(place, requirements)).toEqual([]);
    expect(fitCategories(place, requirements, data)).toEqual(fitCategories(ratings(null), requirements, [ratings(null), data[1]]));
    expect(fitCategories(place, requirements, data).every(c => Number.isFinite(c.score))).toBe(true);
  });
  it("retains all four conflicts for observed zero ratings", () => {
    const place = ratings(0);
    expect(fitConstraints(place, requirements)).toHaveLength(4);
  });
  it("does not invent a loved-place character from an unrecognized name", () => {
    const profile = { budgetRange: "budget", preferredClimate: "tropical" };
    expect(ranked({ ...profile, lovedPlaces: ["Unlisted imaginary place xyz"] }))
      .toEqual(ranked(profile));
  });
  it("does not treat a whole country average as a known loved city", () => {
    const profile = { noiseTolerance: "low" };
    expect(ranked({ ...profile, lovedPlaces: ["France"] }))
      .toEqual(ranked(profile));
  });
  it("imputes missing fields from the supplied dataset, independent of prior requests", () => {
    const base = { ...LOCATIONS[0], country: "Fixture country", community_score: null };
    const low = [base, { ...base, id: "other", community_score: 10 }];
    const high = [base, { ...base, id: "other", community_score: 90 }];
    const community = (data: typeof low) => fitCategories(base, { communityVibes: ["local"] }, data).find(c => c.category === "community")!.score;
    const first = community(low);
    expect(community(high)).toBeGreaterThan(first);
    expect(community(low)).toBe(first);
  });
  it("resolves estimates from the supplied dataset, independent of prior requests", () => {
    const low = [{ ...LOCATIONS[0], healthcare_score: 10 }];
    const high = [{ ...LOCATIONS[0], healthcare_score: 90 }];
    expect(resolvePlace("Unlisted imaginary place xyz", low).location.healthcare_score).toBe(10);
    expect(resolvePlace("Unlisted imaginary place xyz", high).location.healthcare_score).toBe(90);
    expect(resolvePlace("Unlisted imaginary place xyz", low).location.healthcare_score).toBe(10);
  });
});
