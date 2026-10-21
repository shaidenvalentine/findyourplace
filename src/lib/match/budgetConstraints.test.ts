import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { fitConstraints } from "./engine";

it.each([["budget", 1500], ["mid-range", 4000]] as const)("flags costs above the displayed %s budget ceiling", (budgetRange, ceiling) => {
  const atLimit = { ...LOCATIONS[0], cost_of_living_score: 80, monthly_budget_usd: ceiling };
  const over = { ...atLimit, monthly_budget_usd: ceiling + 500 };
  expect(fitConstraints(atLimit, { budgetRange }, [atLimit])).toEqual([]);
  expect(fitConstraints(over, { budgetRange }, [over]).some(c => c.reason.includes("monthly"))).toBe(true);
});
it("does not apply a numeric ceiling to the no-ceiling budget answer", () => {
  const place = { ...LOCATIONS[0], monthly_budget_usd: 10000, cost_of_living_score: 10 };
  expect(fitConstraints(place, { budgetRange: "luxury" }, [place])).toEqual([]);
});
it("retains the affordability warning when a monthly estimate is unavailable", () => {
  const place = { ...LOCATIONS[0], monthly_budget_usd: null, cost_of_living_score: 10 };
  expect(fitConstraints(place, { budgetRange: "budget" }, [place])).toHaveLength(1);
});

it.each([["budget", 2000], ["mid-range", 4500]] as const)("does not call a place affordable when it exceeds the %s ceiling", async (budgetRange, monthly_budget_usd) => {
  const { scoreLocations } = await import("../scoring");
  const place = { ...LOCATIONS[0], monthly_budget_usd, cost_of_living_score: 95, rent_score: 95 };
  const [result] = scoreLocations([place], { budgetRange });
  expect(result.tradeoffs.some(t => t.includes("Estimated monthly cost"))).toBe(true);
  expect(result.reasons).not.toContain("Affordable cost of living with excellent value");
});
it("preserves the affordability explanation for an estimate within budget", async () => {
  const { scoreLocations } = await import("../scoring");
  const place = { ...LOCATIONS[0], monthly_budget_usd: 1200, cost_of_living_score: 95, rent_score: 95 };
  expect(scoreLocations([place], { budgetRange: "budget" })[0].reasons).toContain("Affordable cost of living with excellent value");
});
