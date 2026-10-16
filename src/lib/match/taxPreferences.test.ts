import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { rankLocationsV2 } from "./engine";

const places = [
  { ...LOCATIONS[0], id: "low-tax", name: "Low tax", tax_friendliness_score: 95 },
  { ...LOCATIONS[0], id: "high-tax", name: "High tax", tax_friendliness_score: 10 },
];

it.each(["somewhat", "very-sensitive"])("uses %s tax interest without requiring a budget answer", taxSensitivity => {
  const results = rankLocationsV2(places, { taxSensitivity });
  expect(results[0].location.id).toBe("low-tax");
  expect(results[0].displayScore).toBeGreaterThan(results[1].displayScore);
});

it("does not invent an affordability preference when only taxes matter", () => {
  const alternatives = [
    { ...places[0], id: "cheap", cost_of_living_score: 95, rent_score: 95 },
    { ...places[0], id: "expensive", cost_of_living_score: 10, rent_score: 10 },
  ];
  const results = rankLocationsV2(alternatives, { taxSensitivity: "very-sensitive" });
  expect(results[0].displayScore).toBe(results[1].displayScore);
});

it("ignores tax values when taxes are not a factor", () => {
  const results = rankLocationsV2(places, { taxSensitivity: "not-sensitive" });
  expect(results[0].displayScore).toBe(results[1].displayScore);
});

it("does not explain a tax-only fit as a requested affordability benefit", async () => {
  const { scoreLocations } = await import("../scoring");
  const result = scoreLocations([{ ...places[0], cost_of_living_score: 95 }], { taxSensitivity: "very-sensitive" })[0];
  expect(result.reasons).not.toContain("Affordable cost of living with excellent value");
  expect(result.reasons).toContain("Favorable tax environment");
});
