import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { rankLocationsV2 } from "./engine";

// Controlled twins isolate the preference from geography or city popularity.
const places = [
  { ...LOCATIONS[0], id: "weak-care", name: "Weak care", healthcare_score: 20 },
  { ...LOCATIONS[0], id: "strong-care", name: "Strong care", healthcare_score: 90 },
];

it("does not infer healthcare importance when it was not expressed", () => {
  const ranked = rankLocationsV2(places, {});
  expect(ranked[0].totalScore).toBe(ranked[1].totalScore);
  expect(rankLocationsV2(places, { healthcarePriority: "low" })).toEqual(ranked);
});

it("uses the healthcare answer even when safety and fitness are unspecified", () => {
  const ranked = rankLocationsV2(places, { healthcarePriority: "essential" });
  expect(ranked[0].location.id).toBe("strong-care");
  expect(ranked[0].displayScore).toBeGreaterThan(ranked[1].displayScore);
});

it("gives essential healthcare more influence than nice-to-have healthcare", () => {
  const gap = (healthcarePriority: string) => {
    const ranked = rankLocationsV2(places, { healthcarePriority, wellnessImportance: "high" });
    return ranked[0].totalScore - ranked[1].totalScore;
  };
  expect(gap("essential")).toBeGreaterThan(gap("nice"));
  expect(gap("nice")).toBeGreaterThan(gap("low"));
});

it("does not use healthcare quality as a substitute for safety when medical care is unrequested", () => {
  const ranked = rankLocationsV2(places, { safetyPriority: "important" });
  expect(ranked[0].totalScore).toBe(ranked[1].totalScore);
});

it("does not infer outdoor recreation from a gym preference", () => {
  const twins = [
    { ...LOCATIONS[0], id: "low-outdoors", outdoor_score: 10 },
    { ...LOCATIONS[0], id: "high-outdoors", outdoor_score: 95 },
  ];
  const ranked = rankLocationsV2(twins, { gymCulture: "important" });
  expect(ranked[0].totalScore).toBe(ranked[1].totalScore);
});

it("still rewards outdoors when requested alongside fitness", () => {
  const twins = [
    { ...LOCATIONS[0], id: "low-outdoors", outdoor_score: 10 },
    { ...LOCATIONS[0], id: "high-outdoors", outdoor_score: 95 },
  ];
  expect(rankLocationsV2(twins, { gymCulture: "important", outdoorUrban: "outdoor" })[0].location.id).toBe("high-outdoors");
});
