import { describe, expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { fitConstraints } from "./engine";

describe("climate constraint evidence", () => {
  it.each([null, NaN, Infinity, -Infinity])("does not assert a seasonal conflict from missing or invalid data (%s)", value => {
    const location = { ...LOCATIONS[0], avg_temp_winter: value, avg_temp_summer: value };
    expect(fitConstraints(location, { preferredClimate: "tropical" }, [location])).toEqual([]);
    expect(fitConstraints(location, { preferredClimate: "cold" }, [location])).toEqual([]);
  });

  it("retains observed conflicts, including a zero-degree winter", () => {
    const location = { ...LOCATIONS[0], avg_temp_winter: 0, avg_temp_summer: 35 };
    expect(fitConstraints(location, { preferredClimate: "tropical" }, [location])).toEqual([
      { factor: 0.6, reason: "Winter temperatures conflict with your tropical climate preference" },
    ]);
    expect(fitConstraints(location, { preferredClimate: "cold" }, [location])).toEqual([
      { factor: 0.65, reason: "Hot summers conflict with your cool climate preference" },
    ]);
    expect(fitConstraints(location, { workStyle: "remote" }, [location])).toEqual([]);
  });
});
