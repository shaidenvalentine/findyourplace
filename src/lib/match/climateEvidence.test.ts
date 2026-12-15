import { describe, expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { fitConstraints, fitCategories } from "./engine";

describe("climate constraint evidence", () => {
  it("distinguishes a mild Mediterranean climate from year-round tropical heat", () => {
    const climate = (winter: number, summer: number) => fitCategories(
      { ...LOCATIONS[0], avg_temp_winter: winter, avg_temp_summer: summer },
      { preferredClimate: "mediterranean" }, LOCATIONS
    ).find(c => c.category === "climate")!.score;
    expect(climate(13, 27)).toBeGreaterThan(climate(26, 30));
  });
  it("flags limited beach access once even with overlapping answers", () => {
    const inland = { ...LOCATIONS[0], beach_access_score: 5 };
    expect(fitConstraints(inland, { beachMountain: "beach" })).toHaveLength(1);
    expect(fitConstraints(inland, { beachMountain: "beach", mustHaves: ["beach"] })).toHaveLength(1);
  });
  it.each([null, NaN, Infinity, -Infinity])("does not assert a seasonal conflict from missing or invalid data (%s)", value => {
    const location = { ...LOCATIONS[0], avg_temp_winter: value, avg_temp_summer: value };
    expect(fitConstraints(location, { preferredClimate: "tropical" })).toEqual([]);
    expect(fitConstraints(location, { preferredClimate: "cold" })).toEqual([]);
  });

  it("retains observed conflicts, including a zero-degree winter", () => {
    const location = { ...LOCATIONS[0], avg_temp_winter: 0, avg_temp_summer: 35 };
    expect(fitConstraints(location, { preferredClimate: "tropical" })).toEqual([
      { factor: 0.6, reason: "Winter temperatures conflict with your tropical climate preference" },
    ]);
    expect(fitConstraints(location, { preferredClimate: "cold" })).toEqual([
      { factor: 0.65, reason: "Hot summers conflict with your cool climate preference" },
    ]);
    expect(fitConstraints(location, { workStyle: "remote" })).toEqual([]);
  });
});

it("prefers consistent tropical warmth to large temperature swings at the same average",()=>{
  const score = (winter:number,summer:number)=>fitCategories(
    {...LOCATIONS[0],avg_temp_winter:winter,avg_temp_summer:summer},
    {preferredClimate:"tropical"}, LOCATIONS
  ).find(c=>c.category==="climate")!.score;
  expect(score(26,30)).toBeGreaterThan(score(18,38));
});
