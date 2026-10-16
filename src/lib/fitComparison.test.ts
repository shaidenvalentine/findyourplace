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
