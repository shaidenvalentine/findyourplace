import { expect, it } from "vitest";
import { normalizeProfileHeuristic } from "./profileNormalizer";
import { profileExtractionSchema } from "./profileExtractionSchema";
import { rankLocationsV2 } from "./match/engine";
import { LOCATIONS } from "@/data/locations";

it.each([
  "Healthcare is nice to have.",
  "Healthcare is important.",
  "Healthcare is essential and airport access is important.",
  "I work remotely and love beaches. Safety is essential.",
  "Tax optimization is a priority. I enjoy mountains and quiet places.",
  "I prefer luxury and city life. I work in finance.",
])("fallback preferences satisfy the same contract as model extraction: %s", text => {
  const inputs = normalizeProfileHeuristic(text, "Bali").inputs;
  expect(profileExtractionSchema.safeParse(inputs).success).toBe(true);
});

it("nice-to-have healthcare survives extraction and influences matching", () => {
  const { inputs } = normalizeProfileHeuristic("Healthcare is nice to have.", "");
  const places = [
    { ...LOCATIONS[0], id: "weak-care", name: "Weak care", healthcare_score: 10 },
    { ...LOCATIONS[0], id: "strong-care", name: "Strong care", healthcare_score: 95 },
  ];
  const results = rankLocationsV2(places, inputs);
  expect(results[0].location.id).toBe("strong-care");
  expect(results[0].displayScore).toBeGreaterThan(results[1].displayScore);
});

it("does not extract an unsupported industry matching signal", () => {
  expect(normalizeProfileHeuristic("I work in finance and design software.", "").inputs.industries).toBeUndefined();
  expect(profileExtractionSchema.parse({ industries: ["finance"], workStyle: "remote" })).toEqual({ workStyle: "remote" });
});
