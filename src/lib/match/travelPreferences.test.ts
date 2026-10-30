import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { rankLocationsV2 } from "./engine";

it("does not treat an airport preference as a request for local public transit", () => {
  const places = [
    { ...LOCATIONS[0], id: "low-transit", transit_score: 10 },
    { ...LOCATIONS[0], id: "high-transit", transit_score: 95 },
  ];
  const results = rankLocationsV2(places, { airportImportance: "essential" });
  expect(results[0].displayScore).toBe(results[1].displayScore);
});

it("does not let local transit compensate for poor airport connectivity", () => {
  const places = [
    { ...LOCATIONS[0], id: "airport", airport_connectivity_score: 80, transit_score: 10 },
    { ...LOCATIONS[0], id: "transit", airport_connectivity_score: 60, transit_score: 95 },
  ];
  expect(rankLocationsV2(places, { airportImportance: "essential" })[0].location.id).toBe("airport");
});
