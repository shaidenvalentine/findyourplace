import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { assessedFitLabels } from "./match/engine";
import { CategoryBars } from "@/components/results/CategoryBars";

it("does not interpret explicit indifference or empty choices as assessed fit", () => {
  expect([...assessedFitLabels({ communityVibes: [], mustHaves: [], taxSensitivity: "not-sensitive", healthcarePriority: "low" })]).toEqual([]);
});
it("marks only supported categories and their comparison groups", () => {
  const labels = assessedFitLabels({ workStyle: "remote", healthcarePriority: "essential" });
  expect(labels.has("Career & Work")).toBe(true);
  expect(labels.has("Career & Opportunity")).toBe(true);
  expect(labels.has("Health & Wellness")).toBe(true);
  expect(labels.has("Lifestyle Fit")).toBe(true);
  expect(labels.has("Community Fit")).toBe(false);
  expect(labels.has("Cost & Value")).toBe(false);
});
it("replaces the neutral prior with Not assessed and no filled score bar", () => {
  const html = renderToStaticMarkup(createElement(CategoryBars, { items: [{label: "Community & Social", score: 70, assessed: false}] }));
  expect(html).toContain("Not assessed");
  expect(html).not.toContain(">70<");
  expect(html).not.toContain("width:70%");
});
it("retains an expressed preference's numeric category score", () => {
  const html = renderToStaticMarkup(createElement(CategoryBars, {items: [{label:"Climate Fit", score:70, assessed:true}]}));
  expect(html).toContain(">70<");
  expect(html).toContain("width:70%");
});
