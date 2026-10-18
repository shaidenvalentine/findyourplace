import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { loadQuizProgress, saveQuizProgress } from "./draft";
const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal("window", {});
  vi.stubGlobal("sessionStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) });
});
afterEach(() => vi.unstubAllGlobals());
it("retains explicit none selections and the current step across reloads", () => {
  const progress = { idx: 9, answers: { lifestyleMode: "rooted", communityVibes: [], mustHaves: [] } };
  saveQuizProgress(progress);
  expect(loadQuizProgress()).toEqual(progress);
});
it.each([
  { idx: -1, answers: {} }, { idx: 1.5, answers: {} },
  { idx: 1, answers: null }, { idx: 1, answers: [] },
])("ignores unusable progress instead of crashing the quiz: %j", progress => {
  data.set("fyp:quiz", JSON.stringify(progress));
  expect(loadQuizProgress()).toBeNull();
});
it("drops stale or incorrectly typed choices while retaining valid answers", () => {
  data.set("fyp:quiz", JSON.stringify({ idx: 2, answers: { lifestyleMode: "rooted", beachMountain: "removed-option", preferredClimate: ["cold"], communityVibes: ["expat", "removed-option"], mustHaves: [], arbitrary: "ignored" } }));
  expect(loadQuizProgress()?.idx).toBe(1);
  expect(loadQuizProgress()?.answers).toEqual({ lifestyleMode: "rooted", communityVibes: ["expat"], mustHaves: [] });
});
it("bounds an old saved step to the current quiz length", () => {
  data.set("fyp:quiz", JSON.stringify({ idx: 99, answers: {} }));
  expect(loadQuizProgress()?.idx).toBe(9);
});
