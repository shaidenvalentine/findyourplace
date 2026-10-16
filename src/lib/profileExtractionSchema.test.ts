import { describe, expect, it } from "vitest";
import { profileExtractionSchema, profileRequestSchema } from "./profileExtractionSchema";
import { normalizeProfileHeuristic } from "./profileNormalizer";

describe("profile extraction boundary", () => {
  it("does not invent a budget or daily rhythm from unrelated prose", () => {
    const { inputs } = normalizeProfileHeuristic("I work remotely as a software developer.", "London");
    expect(inputs.workStyle).toBe("remote");
    expect(inputs.budgetRange).toBeUndefined();
    expect(inputs.noiseTolerance).toBeUndefined();
  });
  it.each([null, [], "remote", { budgetRange: "wealthy" }, { lovedPlaces: "Bali" }, { mustHaves: ["anything"] }])("rejects malformed model signals: %j", (value) => {
    expect(profileExtractionSchema.safeParse(value).success).toBe(false);
  });
  it("strips fields the model must not control or retain", () => {
    expect(profileExtractionSchema.parse({ currentCity: "invented", profileText: "private prose", budgetRange: "budget", unlocked: true }))
      .toEqual({ budgetRange: "budget" });
  });
  it("accepts valid supported signals without adding defaults", () => {
    expect(profileExtractionSchema.parse({ lovedPlaces: [" Bali "], healthcarePriority: "essential" }))
      .toEqual({ lovedPlaces: ["Bali"], healthcarePriority: "essential" });
  });
  it.each([null, [], { profileText: 42 }, { profileText: "x".repeat(40), currentCity: {} }, { profileText: "x".repeat(12001) }])("rejects invalid requests: %j", (value) => {
    expect(profileRequestSchema.safeParse(value).success).toBe(false);
  });
});
