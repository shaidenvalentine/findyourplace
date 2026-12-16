import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCATIONS } from "@/data/locations";
import { toPlanPlace } from "@/lib/planner";
import { Planner } from "./Planner";

it("shows both paid ranking entitlements and durations in the visible comparison table", () => {
  const page = renderToStaticMarkup(createElement(Planner, {
    places: LOCATIONS.map(toPlanPlace), cloud: null, selling: true, active: false, fromReport: false,
  }));
  const rows = page.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/g)?.map(row=>row.replace(/<[^>]*>/g," ").replace(/\s+/g," "));
  expect(rows?.[0]).toMatch(/Report \$14\.99 once Plus \$4\.99 monthly/);
  expect(rows?.find(row=>row.includes("Full personal ranking"))).toContain("One quiz Every quiz");
  expect(rows?.find(row=>row.includes("Online report access"))).toContain("Always Paid period");
});
