import { describe, expect, it } from "vitest";
import { normalizeProfileHeuristic } from "./profileNormalizer";

describe("conservative heuristic preferences", () => {
  it.each([
    ["I avoid expensive or unsafe places.", ["expensive", "high-crime"]],
    ["We need to avoid high-crime areas and expensive cities.", ["high-crime", "expensive"]],
    ["Avoid unsafe and high crime destinations.", ["high-crime"]],
  ])("keeps both supported avoidances without duplicates: %s", (text, expected) => {
    expect(normalizeProfileHeuristic(text, "").inputs.dealBreakers).toEqual(expected);
  });
  it.each([
    ["I want to avoid expensive places.", "expensive"],
    ["She avoids high-crime cities.", "high-crime"],
    ["I must avoid unsafe areas.", "high-crime"],
    ["Avoid expensive destinations.", "expensive"],
  ])("preserves explicit supported avoidances: %s", (text, value) => {
    expect(normalizeProfileHeuristic(text, "").inputs.dealBreakers).toEqual([value]);
  });
  it.each([
    "I don't avoid expensive places.",
    "I used to avoid expensive places.",
    "I avoid expensive places unless they have good healthcare.",
    "My friend avoids unsafe areas.",
    "I do not avoid expensive or unsafe places.",
    "I avoid expensive and unsafe cities unless work requires it.",
    "My friend avoids expensive and unsafe areas.",
    "I enjoy expensive places.",
  ])("does not invent an avoidance from negation, history or someone else: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.dealBreakers).toBeUndefined();
  });
  it.each(["I enjoy premium coffee.", "I work in luxury hospitality.", "I have expensive taste.", "I have a high budget."])("does not turn taste or an unspecified high budget into no spending ceiling: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.budgetRange).toBeUndefined();
  });
  it.each(["My budget is unlimited.", "I have an unlimited budget."])("retains explicit unlimited budgets: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.budgetRange).toBe("luxury");
  });
  it("does not reverse a rejected unlimited budget", () => {
    expect(normalizeProfileHeuristic("I do not have an unlimited budget.", "").inputs.budgetRange).toBeUndefined();
  });
  it("does not invent a temperature preference from sunshine alone", () => {
    expect(normalizeProfileHeuristic("I like sunny days.", "").inputs.preferredClimate).toBeUndefined();
  });
  it.each([
    ["I love sunny days and cold weather.", "cold"],
    ["I want four seasons with sunny days.", "temperate"],
  ])("does not let sunshine override explicit climate preference: %s", (text, climate) => {
    expect(normalizeProfileHeuristic(text, "").inputs.preferredClimate).toBe(climate);
  });
  it.each(["I am a freelance chef.", "I work as a freelance photographer.", "I am a freelance fitness instructor."])("does not infer remote work from freelance employment: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.workStyle).toBeUndefined();
  });
  it.each(["I love remote islands.", "I enjoy remote mountain villages.", "I remotely control a telescope.", "I work on remote sensing."])("does not confuse remoteness with remote employment: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.workStyle).toBeUndefined();
  });
  it.each(["I freelance remotely.", "I work from anywhere.", "I run an online business.", "I work remotely.", "My job is remote.", "I have a remote job.", "I am a remote worker."])("retains explicit remote work signals: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.workStyle).toBe("remote");
  });
  it("recognizes common plural terrain words without substring matches", () => {
    expect(normalizeProfileHeuristic("I love beaches.", "").inputs.beachMountain).toBe("beach");
    expect(normalizeProfileHeuristic("I enjoy mountains and trails.", "").inputs.beachMountain).toBe("mountains");
  });
  it("does not borrow essential healthcare importance for airport access", () => {
    const { inputs } = normalizeProfileHeuristic("Healthcare is essential and airport access is important.", "");
    expect(inputs.healthcarePriority).toBe("essential");
    expect(inputs.airportImportance).toBe("important");
  });
  it.each(["Airport access is essential.", "I fly often."])("retains explicit essential travel signals: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.airportImportance).toBe("essential");
  });
  it.each(["I drove past the airport.", "I need reliable internet connectivity."])("does not infer travel priority from incidental mentions: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.airportImportance).toBeUndefined();
  });
  it.each([
    ["I hate humid tropical weather.", "preferredClimate"],
    ["I don't like nightlife or partying.", "noiseTolerance"],
    ["I do not want to live near the beach.", "beachMountain"],
    ["I dislike cold weather.", "preferredClimate"],
    ["I want to avoid expensive luxury destinations.", "budgetRange"],
    ["I am a researcher who likes books.", "beachMountain"],
    ["I am proactive and interested in architecture.", "wellnessImportance"],
  ])("does not convert negative or incidental text into a positive preference: %s", (text, key) => {
    expect(normalizeProfileHeuristic(text, "").inputs).not.toHaveProperty(key);
  });
  it("retains positive signals in a separate clause", () => {
    const { inputs } = normalizeProfileHeuristic("I hate humid weather, but I love a mild climate. I work remotely.", "");
    expect(inputs.preferredClimate).toBe("mediterranean");
  });
  it("does not turn a preference into a non-negotiable", () => {
    expect(normalizeProfileHeuristic("I enjoy beaches and affordable places.", "").inputs.mustHaves).toBeUndefined();
  });
  it("retains explicit non-negotiables", () => {
    expect(normalizeProfileHeuristic("It must be affordable. Living near a beach is non-negotiable.", "").inputs.mustHaves)
      .toEqual(["affordable", "beach"]);
  });
});

describe("profile tax sensitivity", () => {
  it("captures explicit low-priority taxes in a compound statement without reversing climate", () => {
    const { inputs } = normalizeProfileHeuristic(
      "I work remotely and want a quiet coastal town where I can surf year-round, avoid cold winters, and live on US$2,000 per month. Nightlife and low taxes are not priorities.",
      "Chicago"
    );

    expect(inputs.taxSensitivity).toBe("not-sensitive");
    expect(inputs.preferredClimate).toBeUndefined();
  });

  it.each([
    "Taxes are not a priority. I work remotely and love the beach.",
    "Tax is not important to me.",
    "Taxes aren't my top priority.",
    "Taxes aren’t a concern.",
    "I don't care about taxes.",
    "I don’t care about low taxes.",
    "Low taxes do not matter to me.",
    "Taxation doesn't matter.",
    "I am not tax-sensitive.",
    "I am not very tax sensitive.",
  ])("honors explicit indifference: %s", (text) => {
    const result = normalizeProfileHeuristic(text, "London");
    expect(result.inputs.taxSensitivity).toBe("not-sensitive");
    expect(result.readback).toContainEqual({
      key: "taxSensitivity", label: "Taxes matter", value: "Not Sensitive",
    });
  });

  it.each([
    "Low tax is important to me.",
    "I want a tax-free destination.",
    "Tax optimization is a priority.",
    "I am tax sensitive, but nightlife is not a priority.",
    "Not only taxes matter; safety matters too.",
  ])("retains affirmative tax signals: %s", (text) => {
    expect(normalizeProfileHeuristic(text, "London").inputs.taxSensitivity)
      .toBe("very-sensitive");
  });

  it.each(["I prefer taxis to driving.", "I work remotely near the beach."])(
    "does not infer a tax preference from unrelated text: %s", (text) => {
      expect(normalizeProfileHeuristic(text, "").inputs.taxSensitivity).toBeUndefined();
    },
  );
});

describe("explicit healthcare and tax priorities", () => {
  it.each(["I work in healthcare.", "I read medical journals.", "My sister works in a medical clinic."])("does not infer healthcare needs from biography: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.healthcarePriority).toBeUndefined();
  });
  it("preserves nice-to-have healthcare without escalating it", () => {
    expect(normalizeProfileHeuristic("Healthcare is nice to have.", "").inputs.healthcarePriority).toBe("nice");
  });
  it.each(["Healthcare is essential.", "Access to medical care is non-negotiable."])("retains explicit healthcare requirements: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.healthcarePriority).toBe("essential");
  });
  it.each(["I work as a tax accountant.", "I filed my taxes yesterday.", "I dislike tax havens."])("does not infer tax optimization from incidental or negative mentions: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.taxSensitivity).toBeUndefined();
  });
});

describe("multiple terrain preferences", () => {
  it.each([
    "I love beaches and mountains.",
    "I enjoy hiking. I also enjoy surfing near the ocean.",
    "Mountains and trails appeal to me, and I love the coast too.",
  ])("retains both terrain choices instead of always choosing beaches: %s", text => {
    expect(normalizeProfileHeuristic(text, "").inputs.beachMountain).toBe("either");
  });
  it("does not include rejected terrain in the combined choice", () => {
    expect(normalizeProfileHeuristic("I dislike beaches, but I love mountains.", "").inputs.beachMountain).toBe("mountains");
    expect(normalizeProfileHeuristic("I love beaches, but I dislike mountains.", "").inputs.beachMountain).toBe("beach");
  });
});
