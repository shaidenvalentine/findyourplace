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
