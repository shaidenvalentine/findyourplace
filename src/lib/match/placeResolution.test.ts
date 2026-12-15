import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { resolvePlace } from "./resolve";
import { rankLocationsV2 } from "./engine";

it.each([
  ["New York", "New York City"], ["Brooklyn, NY", "New York City"],
  ["NYC, USA", "New York City"], ["Pererenan, Bali", "Canggu"],
  ["Seseh Bali", "Canggu"], ["Canggu Bali", "Canggu"],
  ["London, UK", "London"], ["LA, CA", "Los Angeles"],
  ["Dubai, United Arab Emirates", "Dubai"], ["Venice Beach, CA", "Los Angeles"],
  ["London UK", "London"], ["New York United States", "New York City"],
])("resolves %s to %s", (input, name) => {
  expect(resolvePlace(input, LOCATIONS).matched?.name).toBe(name);
});

it.each(["Venice", "Venice, Italy", "London, Ontario, Canada", "Paris, USA", "New London", "Hollywood, Florida", "Brooklynshire", "Unknown, Singapore", "Paris Bali", "Paris Canada"])(
  "does not invent a current city or loved place for %s", input => {
    expect(resolvePlace(input, LOCATIONS).matched).toBeNull();
    const scores = (lovedPlaces: string[]) => rankLocationsV2(LOCATIONS, { lovedPlaces, workStyle: "remote" })
      .map(r => [r.location.id, r.totalScore]);
    expect(scores([input])).toEqual(scores([]));
  },
);

it("resolves all canonical city and country pairs in the supplied dataset", () => {
  for (const place of LOCATIONS) {
    expect(resolvePlace(place.name + ", " + place.country, LOCATIONS).matched?.id, place.name).toBe(place.id);
  }
});
