import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CircuitSection } from "@/components/results/PaidReveal";
import { generateAnnualCircuit } from "./circuitGenerator";
import { LOCATIONS } from "@/data/locations";

it("shows budget conflicts and booking checks without promising ideal weather", () => {
  const circuit = generateAnnualCircuit([{ ...LOCATIONS[0], monthly_budget_usd: 9000 }], {
    lifestyleMode: "nomadic", budgetRange: "budget",
  })!;
  const html = renderToStaticMarkup(createElement(CircuitSection, { circuit }));
  expect(html).toContain("exceeds your $1,500 budget range");
  expect(html).toContain("Check current weather, entry requirements, and costs before booking");
  expect(html).not.toContain("follows your ideal weather");
  delete circuit.stops[0].tradeoffs;
  expect(() => renderToStaticMarkup(createElement(CircuitSection, { circuit }))).not.toThrow();
});
