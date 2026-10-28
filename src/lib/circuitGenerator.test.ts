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
