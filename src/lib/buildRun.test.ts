import { expect, it } from "vitest";
import { buildScoredRun } from "./buildRun";
import { toFreeRun } from "./run";

it("keeps quiz and AI results numerically identical for identical confirmed preferences", () => {
  const options = {
    runId: "synthetic-run", createdAt: 1,
    inputs: { currentCity: "Bali", preferredClimate: "tropical", workStyle: "remote", budgetRange: "budget" },
  };
  const quiz = buildScoredRun({ ...options, source: "quiz" });
  const ai = buildScoredRun({ ...options, source: "ai-profile" });
  expect(ai.ranking).toEqual(quiz.ranking);
  expect(quiz.topTieCount).toBe(quiz.ranking.filter(item => item.totalScore === quiz.topTease.score).length);
  expect(ai.lifeChange).toEqual(quiz.lifeChange);
  expect(ai.topTease.score).toBe(ai.ranking[0].totalScore);
  expect(ai.lifeChange.bestScore).toBe(ai.ranking[0].totalScore);
  expect(ai.lifeChange.overallDelta).toBe(ai.lifeChange.bestScore - ai.currentCityFit.score);
  expect(ai.ranking.find(place => place.id === ai.currentCityFit.resolvedId)?.totalScore).toBe(ai.currentCityFit.score);
});

it("identifies newly scored results while keeping paid data off the free surface", () => {
  const run = buildScoredRun({ runId: "synthetic-run", createdAt: 1, source: "quiz", inputs: { lifestyleMode: "nomadic", preferredClimate: "cold" } });
  const free = JSON.parse(JSON.stringify(toFreeRun(run)));
  expect(free.scoringVersion).toBe("2026-12-15.1");
  expect(free).not.toHaveProperty("ranking");
  expect(free).not.toHaveProperty("circuit");
});
