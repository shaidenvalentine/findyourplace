import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { rankLocationsV2 } from "./engine";

it.each([
  ["beach", "beach_access_score"],
  ["mountains", "mountain_access_score"],
] as const)("does not substitute generic outdoor amenities for requested %s access", (beachMountain, field) => {
  const places = [
    { ...LOCATIONS[0], id: "terrain", [field]: 60, outdoor_score: 30 },
    { ...LOCATIONS[0], id: "generic", [field]: 40, outdoor_score: 100 },
  ];
  const ranked = rankLocationsV2(places, { beachMountain });
  expect(ranked[0].location.id).toBe("terrain");
  expect(ranked[0].displayScore).toBeGreaterThan(ranked[1].displayScore);
});

it("either terrain still requires beach or mountain access", () => {
  const places = [
    { ...LOCATIONS[0], id: "terrain", beach_access_score: 70, mountain_access_score: 40, outdoor_score: 30 },
    { ...LOCATIONS[0], id: "generic", beach_access_score: 40, mountain_access_score: 40, outdoor_score: 100 },
  ];
  expect(rankLocationsV2(places, { beachMountain: "either" })[0].location.id).toBe("terrain");
});

it("keeps general nature access relevant when explicitly requested", () => {
  const places = [
    { ...LOCATIONS[0], id: "low", outdoor_score: 40 },
    { ...LOCATIONS[0], id: "high", outdoor_score: 90 },
  ];
  expect(rankLocationsV2(places, { mustHaves: ["nature"] })[0].location.id).toBe("high");
});

it("does not count fitness importance as a separate nature preference", () => {
  const ranked = rankLocationsV2(LOCATIONS.slice(0, 2), { wellnessImportance: "high" });
  for (const place of ranked) {
    expect(place.categoryScores.find((category) => category.category === "nature")?.score).toBe(50);
  }
});

it("honors the explicit out-in-nature answer beyond low urban energy", () => {
  const places = [
    { ...LOCATIONS[0], id: "low-outdoors", outdoor_score: 20 },
    { ...LOCATIONS[0], id: "high-outdoors", outdoor_score: 90 },
  ];
  const ranked = rankLocationsV2(places, { outdoorUrban: "outdoor" });
  expect(ranked[0].location.id).toBe("high-outdoors");
  expect(ranked[0].totalScore).toBeGreaterThan(ranked[1].totalScore);
  const urban = rankLocationsV2(places, { outdoorUrban: "urban" });
  expect(urban[0].totalScore).toBe(urban[1].totalScore);
});
