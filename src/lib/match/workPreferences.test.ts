import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { rankLocationsV2 } from "./engine";

it("remote work favors reliable internet over an unrequested startup scene", () => {
  const places = [
    { ...LOCATIONS[0], id: "reliable", name: "Reliable", internet_quality_score: 95, startup_ecosystem_score: 10 },
    { ...LOCATIONS[0], id: "startup", name: "Startup", internet_quality_score: 30, startup_ecosystem_score: 95 },
  ];
  expect(rankLocationsV2(places, { workStyle: "remote" })[0].location.id).toBe("reliable");
});

it("a remote worker's career fit does not change with startup density alone", () => {
  const places = [
    { ...LOCATIONS[0], id: "small", name: "Small", startup_ecosystem_score: 10 },
    { ...LOCATIONS[0], id: "large", name: "Large", startup_ecosystem_score: 95 },
  ];
  const scores = rankLocationsV2(places, { workStyle: "remote" }).map(r => r.displayScore);
  expect(scores[0]).toBe(scores[1]);
});

it("still considers startup infrastructure when a remote worker explicitly wants founders", () => {
  const places = [
    { ...LOCATIONS[0], id: "small", name: "Small", startup_ecosystem_score: 10 },
    { ...LOCATIONS[0], id: "large", name: "Large", startup_ecosystem_score: 95 },
  ];
  const results = rankLocationsV2(places, { workStyle: "remote", communityVibes: ["startup"] });
  expect(results[0].location.id).toBe("large");
  expect(results[0].displayScore).toBeGreaterThan(results[1].displayScore);
});

it("explicit founder community activates startup fit without an industry answer", () => {
  const places = [
    { ...LOCATIONS[0], id: "small", startup_ecosystem_score: 10 },
    { ...LOCATIONS[0], id: "large", startup_ecosystem_score: 95 },
  ];
  const results = rankLocationsV2(places, { communityVibes: ["startup"] });
  expect(results[0].location.id).toBe("large");
  expect(results[0].displayScore).toBeGreaterThan(results[1].displayScore);
});

it("uses connectivity before population when remote matches have equal fit", () => {
  const places = [
    { ...LOCATIONS[0], id: "large", name: "Large", internet_quality_score: 55, beach_access_score: 90, population: 200000 },
    { ...LOCATIONS[0], id: "small", name: "Small", internet_quality_score: 65, beach_access_score: 80, population: 2000 },
  ];
  const rows = rankLocationsV2(places, { workStyle: "remote", beachMountain: "beach" });
  expect(rows[0].displayScore).toBe(rows[1].displayScore);
  expect(rows[0].location.id).toBe("small");
});
