import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { generateReasons } from "./scoring";

const climate = [{ category: "climate", label: "Climate Fit", score: 90, weight: 1 }];

it("explains climate with the seasonal fields scored, not unrelated sunshine or a generic rating", () => {
  const location = { ...LOCATIONS[0], avg_temp_winter: 0, avg_temp_summer: 20, sunshine_days: 300, climate_score: 99 };
  const reasons = generateReasons(location, climate, { preferredClimate: "cold" });
  expect(reasons).toContain("Dataset seasonal averages: winter 0°C, summer 20°C");
  expect(generateReasons({ ...location, sunshine_days: 100, climate_score: 10 }, climate, { preferredClimate: "cold" })).toEqual(reasons);
});

it("does not describe ideal weather from missing seasonal observations or an unrequested climate", () => {
  const location = { ...LOCATIONS[0], avg_temp_winter: null, sunshine_days: 300, climate_score: 99 };
  for (const preferences of [{ preferredClimate: "cold" as const }, {}]) {
    expect(generateReasons(location, climate, preferences).join(" ")).not.toMatch(/sunny|ideal climate|excellent weather|seasonal averages/i);
  }
});
