import { createElement } from "react";
import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DeepenMatch } from "@/components/results/DeepenMatch";
import { LockedTopMatch } from "@/components/results/LockedTopMatch";
import type { FreeRun } from "./run";

it("does not let a stale confidence value hide unanswered refinement questions", () => {
  const free = { inputs: {}, confidence: 98 } as FreeRun;
  const html = renderToStaticMarkup(createElement(DeepenMatch, { free, onRefined: () => {} }));
  expect(html).toContain("Sharpen my match");
  expect(html).toContain('width:0%');
  expect(html).toContain("profile completion, not matching accuracy");
  expect(html.replace(/<[^>]*>/g, "")).not.toContain("98%");
  expect(html).not.toContain("preferences complete");
});

it("does not present an uncalibrated confidence percentage at the paywall", () => {
  const html = renderToStaticMarkup(createElement(LockedTopMatch, { score: 80, continent: "Asia", region: null, confidence: 98 }));
  expect(html.replace(/<[^>]*>/g, "")).not.toContain("98%");
  expect(html).not.toContain("confidence");
});

it("counts an explicit empty deal-breaker answer as complete", () => {
  const free = { inputs: { dealBreakers: [] }, confidence: 0 } as unknown as FreeRun;
  const html = renderToStaticMarkup(createElement(DeepenMatch, { free, onRefined: () => {} }));
  expect(html).toContain('width:13%');
  expect(html).toContain("Answer 7 more");
});

it("does not repeat a stale improvement claim at the paywall", () => {
  const html = renderToStaticMarkup(createElement(LockedTopMatch, { score: 63, currentScore: 88, fitDelta: 25, continent: "Asia", region: null }));
  expect(html).not.toContain("+25");
  expect(html).not.toContain("jump over");
  expect(html).toContain("below your current city");
});

it("does not compare with an unknown current-city score", () => {
  const html = renderToStaticMarkup(createElement(LockedTopMatch, { score: 80, fitDelta: 25, continent: "Asia", region: null }));
  expect(html).not.toContain("+25");
  expect(html).not.toContain("where you live now");
});
