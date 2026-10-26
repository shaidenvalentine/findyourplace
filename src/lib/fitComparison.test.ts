import { describe, expect, it } from "vitest";
import { fitComparisonHeadline } from "./fitComparison";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LifeChangeCompare } from "@/components/results/LifeChangeCompare";

describe("fit comparison claims", () => {
  it("reports the current city as stronger for the reported 88 versus 63 case", () => {
    expect(fitComparisonHeadline(88, 63)).toBe("Your current city scores higher on fit than this recommendation.");
  });
  it("never claims improvement for a lower score, even with individual category gains", () => {
    for (let current = 1; current <= 99; current++) {
      for (let recommended = 0; recommended < current; recommended++) {
        expect(fitComparisonHeadline(current, recommended, false, { label: "Cost", delta: 40 })).not.toMatch(/better|step up|jumps|leap/);
      }
    }
  });
  it("distinguishes ties, improvement and the same city", () => {
    expect(fitComparisonHeadline(88, 88)).toContain("dead heat");
    expect(fitComparisonHeadline(63, 88)).toContain("+25");
    expect(fitComparisonHeadline(88, 88, true)).toContain("already");
  });
  it("renders older saved results honestly even with a stale improvement headline and delta", () => {
    const html = renderToStaticMarkup(createElement(LifeChangeCompare, {
      city: "Bali",
      lifeChange: {
        currentScore: 88, bestScore: 63, overallDelta: 25,
        headline: "There's an even better match.", alreadyHome: false,
        runnerUpScore: null, categories: [],
      },
    }));
    expect(html).toContain("Your current city scores higher");
    expect(html).toContain("-25");
    expect(html).toContain("your recommended place");
    expect(html).not.toContain("better match");
    expect(html).not.toContain("your best-fit place");
    expect(html).not.toContain("text-success");
  });
});

 it("derives legacy category direction and notes from displayed scores", () => {
    const html = renderToStaticMarkup(createElement(LifeChangeCompare, {
      city: "Bali",
      lifeChange: {
        currentScore: 88, bestScore: 63, overallDelta: -25,
        headline: "Old headline", alreadyHome: false, runnerUpScore: null,
        categories: [{label: "Career & Opportunity", current: 88, best: 63, delta: 25, note: "a bigger stage for your work"}],
      },
    }));
    expect(html).toContain("Lower score for your stated preferences");
    expect(html).not.toContain("a bigger stage");
    expect(html).not.toContain("+25");
    expect(html).not.toContain("bg-success/15");
  });

it("does not celebrate a legacy current-city winner when another place scores higher", () => {
  const html = renderToStaticMarkup(createElement(LifeChangeCompare, {
    city: "Bali",
    lifeChange: {currentScore: 63, bestScore: 63, overallDelta: 0,
      headline: "Already home", alreadyHome: true, runnerUpScore: 88, categories: []},
  }));
  expect(html).toContain("Another place in this saved result scores higher");
  expect(html).not.toContain("already be living");
  expect(html).not.toContain("actually matter");
  expect(html).not.toContain("confirm your #1");
});
