import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { generateAnnualCircuit } from "./circuitGenerator";

it("does not infer snow, visa eligibility, peak seasons, or affordability from generic amenity scores", () => {
  const location = {
    ...LOCATIONS[0],
    latitude: 10,
    avg_temp_summer: 28,
    avg_temp_winter: 26,
    mountain_access_score: 95,
    beach_access_score: 95,
    visa_friendliness_score: 95,
    cost_of_living_score: 95,
    monthly_budget_usd: 9000,
  };
  const circuit = generateAnnualCircuit([location], { lifestyleMode: "nomadic", budgetRange: "budget" })!;
  const claims = circuit.stops.flatMap(stop => [...stop.reasons, ...stop.activities]).join(" ");
  expect(claims).not.toMatch(/ski|snowboard|easy visa|peak beach|perfect|pleasant|great value/i);
  expect(claims).toContain("seasonal temperature estimate");
});

it("does not fabricate a temperature estimate when seasonal observations are missing", () => {
  const circuit = generateAnnualCircuit([
    { ...LOCATIONS[0], avg_temp_summer: null, avg_temp_winter: null },
  ], { lifestyleMode: "nomadic" })!;
  expect(circuit.stops[0].reasons.join(" ")).not.toMatch(/°C|temperature/);
});

it("does not turn generic low-cost and visa scores into a booking promise", () => {
  const circuit = generateAnnualCircuit([
    { ...LOCATIONS[0], mountain_access_score: 0, sunshine_days: 0,
      cost_of_living_score: 95, visa_friendliness_score: 95 },
  ], { lifestyleMode: "nomadic" })!;
  expect(circuit.stops[0].reasons.join(" ")).not.toMatch(/easy visa|great value/i);
});

it("changes the itinerary for cold versus tropical preferences", () => {
  const base = LOCATIONS[0];
  const cold = { ...base, id: "cold", avg_temp_summer: 10, avg_temp_winter: 10 };
  const tropical = { ...base, id: "tropical", avg_temp_summer: 28, avg_temp_winter: 28 };
  const locations = [tropical, cold];
  expect(generateAnnualCircuit(locations, { lifestyleMode: "nomadic", preferredClimate: "cold" })!.stops[0].location.id).toBe("cold");
  expect(generateAnnualCircuit(locations, { lifestyleMode: "nomadic", preferredClimate: "tropical" })!.stops[0].location.id).toBe("tropical");
});

it("applies the user's budget rather than an unsolicited airport bonus", () => {
  const base = LOCATIONS[0];
  const expensive = { ...base, id: "expensive", monthly_budget_usd: 9000, airport_connectivity_score: 100 };
  const affordable = { ...base, id: "affordable", monthly_budget_usd: 1000, airport_connectivity_score: 0 };
  const circuit = generateAnnualCircuit([expensive, affordable], { lifestyleMode: "nomadic", budgetRange: "budget" })!;
  expect(circuit.stops[0].location.id).toBe("affordable");
});

it("keeps seasonal scores within the same display scale as matching", () => {
  const circuit = generateAnnualCircuit(LOCATIONS, { lifestyleMode: "nomadic", beachMountain: "mountains", preferredClimate: "cold" })!;
  expect(circuit.stops.every(stop => stop.seasonScore >= 0 && stop.seasonScore <= 100)).toBe(true);
});

it("follows opposite seasons without changing the source location records", () => {
  const north = { ...LOCATIONS[0], id: "north", latitude: 40, avg_temp_summer: 28, avg_temp_winter: 5 };
  const south = { ...north, id: "south", latitude: -40 };
  const input = [north, south];
  const original = JSON.stringify(input);
  const circuit = generateAnnualCircuit(input, { lifestyleMode: "nomadic", preferredClimate: "tropical" })!;
  expect(circuit.stops.map(stop => stop.location.id)).toEqual(["south", "north"]);
  expect(circuit.stops.flatMap(stop => stop.months)).toHaveLength(12);
  expect(JSON.stringify(input)).toBe(original);
  expect(circuit.stops[0].location).toBe(south);
});

it("retains budget conflicts when all itinerary candidates exceed the budget", () => {
  const circuit = generateAnnualCircuit([{ ...LOCATIONS[0], monthly_budget_usd: 9000 }], {
    lifestyleMode: "nomadic", budgetRange: "budget",
  })!;
  expect((circuit.stops[0] as { tradeoffs?: string[] }).tradeoffs?.join(" ")).toContain("exceeds your $1,500 budget range");
});
