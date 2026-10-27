import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { scoreCurrentCityV2 } from "./engine";
import { rankLocationsV2 } from "./engine";
import type { OnboardingData } from "@/types/onboarding";

const unsafeInlandExpensive = {
  ...LOCATIONS[0], id: "fixture", name: "Fixture", safety_score: 20,
  beach_access_score: 0, cost_of_living_score: 20,
};
const places = [unsafeInlandExpensive];
const fit = (p: OnboardingData) => scoreCurrentCityV2("Fixture", places, p);

it.each(["safety", "beach", "affordable"])("applies %s non-negotiable even without its optional follow-up answer", mustHave => {
  expect(fit({ mustHaves: [mustHave] }).constraintPenalty).toBe(true);
});

it("beach must-have uses beach access rather than generic outdoor amenities", () => {
  const inland = { ...unsafeInlandExpensive, outdoor_score: 100 };
  const coastal = { ...inland, id: "coastal", name: "Coastal", beach_access_score: 100 };
  const data = [inland, coastal];
  const p = { mustHaves: ["beach"] };
  const a = scoreCurrentCityV2("Fixture", data, p);
  const b = scoreCurrentCityV2("Coastal", data, p);
  expect(b.score).toBeGreaterThan(a.score);
  expect(a.constraintPenalty).toBe(true);
  expect(b.constraintPenalty).toBe(false);
});

it("does not add these penalties to a profile that did not request them", () => {
  expect(fit({}).constraintPenalty).toBe(false);
});

it("nightlife non-negotiable affects matching without a daily-rhythm answer", () => {
  const quiet = { ...LOCATIONS[0], id: "quiet", name: "Quiet", nightlife_score: 10 };
  const lively = { ...quiet, id: "lively", name: "Lively", nightlife_score: 90 };
  const ranked = rankLocationsV2([quiet, lively], { mustHaves: ["nightlife"] });
  expect(ranked[0].location.id).toBe("lively");
  expect(ranked[0].displayScore).toBeGreaterThan(ranked[1].displayScore);
});

it("nightlife must-have is not satisfied by walkability or transit alone", () => {
  const walkableQuiet = { ...LOCATIONS[0], id: "quiet", name: "Quiet", nightlife_score: 10, walkability_score: 100, transit_score: 100 };
  const lively = { ...walkableQuiet, id: "lively", name: "Lively", nightlife_score: 90, walkability_score: 30, transit_score: 30 };
  expect(rankLocationsV2([walkableQuiet, lively], { mustHaves: ["nightlife"], noiseTolerance: "high" })[0].location.id).toBe("lively");
});

it("treats too-expensive as an active affordability preference without a budget answer", () => {
  const costly = { ...LOCATIONS[0], id: "costly", cost_of_living_score: 45, rent_score: 45 };
  const affordable = { ...costly, id: "affordable", cost_of_living_score: 85, rent_score: 85 };
  const ranked = rankLocationsV2([costly, affordable], { dealBreakers: ["expensive"] });
  expect(ranked[0].location.id).toBe("affordable");
  expect(ranked[0].totalScore).toBeGreaterThan(ranked[1].totalScore);
});
