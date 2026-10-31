import { expect, it } from "vitest";
import { generateReasons, scoreLocations } from "./scoring";
import { LOCATIONS } from "@/data/locations";

it("does not claim personalized reasons for an empty preference profile", () => {
  expect(scoreLocations(LOCATIONS, {}).every(r => r.reasons.length === 0)).toBe(true);
});

it("does not sell tax benefits to someone who did not request them", () => {
  const place = { ...LOCATIONS[0], cost_of_living_score: 50, tax_friendliness_score: 99, tags: [] };
  const categories = [{ category: "cost", label: "Cost", score: 70, weight: 1 }];
  expect(generateReasons(place, categories, { taxSensitivity: "not-sensitive" })).toEqual([]);
  expect(generateReasons(place, categories, { taxSensitivity: "very-sensitive" })).toContain("Favorable tax environment");
});

it("does not use a beach to explain a mountain preference", () => {
  const place = { ...LOCATIONS[0], beach_access_score: 99, mountain_access_score: 95, tags: [] };
  const reasons = generateReasons(place, [{ category: "nature", label: "Nature", score: 95, weight: 1 }], { beachMountain: "mountains" });
  expect(reasons.join(" ")).toContain("mountain");
  expect(reasons.join(" ")).not.toContain("beach");
});

it("surfaces every constraint penalty even when neutral categories would hide it", () => {
  const place = { ...LOCATIONS[0], safety_score: 0, beach_access_score: 0, cost_of_living_score: 0 };
  const result = scoreLocations([place], { mustHaves: ["safety", "beach", "affordable"] })[0];
  expect(result.tradeoffs).toEqual(expect.arrayContaining([
    "Safety rating falls below your stated requirement",
    "Beach access does not meet your beach requirement",
    "Affordability rating conflicts with your budget requirement",
  ]));
});

it("explains remote-work fit with internet rather than an unrequested startup scene", () => {
  const place = { ...LOCATIONS[0], startup_ecosystem_score: 99, internet_quality_score: 95, tags: [] };
  const reasons = generateReasons(place, [{ category: "career", label: "Career", score: 95, weight: 1 }], { workStyle: "remote" });
  expect(reasons).toContain("Excellent internet infrastructure for remote work");
  expect(reasons).not.toContain("Thriving startup and tech ecosystem");
});

it("explains healthcare fit without inventing a fitness preference", () => {
  const place = { ...LOCATIONS[0], healthcare_score: 95, wellness_score: 95, tags: [] };
  const reasons = generateReasons(place, [{ category: "wellness", label: "Wellness", score: 95, weight: 1 }], { healthcarePriority: "essential" });
  expect(reasons).toContain("Strong healthcare rating for your medical-care priority");
  expect(reasons).not.toContain("Strong wellness culture with gyms, yoga, and health focus");
});

it("does not replace an openness preference with nightlife", () => {
  const place = { ...LOCATIONS[0], culture_openness_score: 70, nightlife_score: 99, tags: [] };
  const reasons = generateReasons(place, [{ category: "culture", label: "Culture", score: 70, weight: 1 }], { cultureTolerance: "important" });
  expect(reasons).not.toContain("Vibrant nightlife and entertainment scene");
});

it("does not explain beach fit using unrelated mountain access", () => {
  const place = { ...LOCATIONS[0], beach_access_score: 75, mountain_access_score: 99, outdoor_score: 99, tags: [] };
  const reasons = scoreLocations([place], { beachMountain: "beach" })[0].reasons;
  expect(reasons.join(" ")).not.toMatch(/mountain|outdoor activities/);
});

it("explains a beach requirement before a conflicting optional mountain preference", () => {
  const place = { ...LOCATIONS[0], beach_access_score: 99, mountain_access_score: 99, tags: [] };
  const reasons = scoreLocations([place], { mustHaves: ["beach"], beachMountain: "mountains" })[0].reasons;
  expect(reasons.join(" ")).toContain("beach");
  expect(reasons.join(" ")).not.toContain("mountain");
});

it("does not explain a general outdoor preference with an unrequested beach", () => {
  const place = { ...LOCATIONS[0], beach_access_score: 99, mountain_access_score: 99, outdoor_score: 90, tags: [] };
  const reasons = scoreLocations([place], { outdoorUrban: "outdoor" })[0].reasons;
  expect(reasons.join(" ")).toContain("outdoor activities");
  expect(reasons.join(" ")).not.toContain("beach");
});

it("warns remote workers about poor internet without inventing local job-market findings", () => {
  const place = { ...LOCATIONS[0], internet_quality_score: 0, startup_ecosystem_score: 99 };
  const result = scoreLocations([place], { workStyle: "remote" })[0];
  expect(result.tradeoffs).toContain("Low internet-quality rating may affect remote work");
  expect(result.tradeoffs.join(" ")).not.toContain("local job market");
});

it("does not warn a remote employee about an unrequested startup ecosystem", () => {
  const place = { ...LOCATIONS[0], internet_quality_score: 30, startup_ecosystem_score: 10 };
  expect(scoreLocations([place], { workStyle: "remote" })[0].tradeoffs.join(" ")).not.toMatch(/startup|job market/);
});

it("warns about a weak startup rating when a founder community was requested", () => {
  const place = { ...LOCATIONS[0], internet_quality_score: 95, startup_ecosystem_score: 0 };
  expect(scoreLocations([place], { communityVibes: ["startup"] })[0].tradeoffs).toContain("Low startup-ecosystem rating for your founder-community preference");
});

it("does not let unanswered categories hide a remote-work weakness", () => {
  const place = { ...LOCATIONS[0], internet_quality_score: 55 };
  expect(scoreLocations([place], { workStyle: "remote" })[0].tradeoffs).toContain("Low internet-quality rating may affect remote work");
});

it.each([0, 55])("shows airport weakness at rating %s when airport access matters", airport_connectivity_score => {
  const place = { ...LOCATIONS[0], airport_connectivity_score };
  expect(scoreLocations([place], { airportImportance: "essential" })[0].tradeoffs).toContain("Limited international flight connections");
});

it("does not describe an unassessed climate as a preference mismatch", () => {
  const place = { ...LOCATIONS[0], humidity_level: 95, internet_quality_score: 95 };
  expect(scoreLocations([place], { workStyle: "remote" })[0].tradeoffs).not.toContain("High humidity levels may take adjustment");
});
