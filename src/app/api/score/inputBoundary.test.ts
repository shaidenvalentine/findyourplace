import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), unlocked: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/runStore", () => ({ getRun: m.get, putRun: m.put, isUnlocked: m.unlocked }));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: () => null }));
vi.mock("@/lib/creators/attribution", () => ({ getAttributedCreator: async () => null }));
vi.mock("@/lib/creators/store", () => ({ getCreatorStore: vi.fn() }));
import { POST as score } from "./route";
import { POST as refine } from "../refine/route";
import { buildScoredRun } from "@/lib/buildRun";

const runId = "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd";
const request = (value: unknown) => new NextRequest("http://localhost/api/test", { method: "POST", body: JSON.stringify(value) });
beforeEach(() => {
  vi.clearAllMocks();
  m.unlocked.mockResolvedValue(false);
  m.get.mockResolvedValue(buildScoredRun({ runId, createdAt: 1, inputs: { currentCity: "Bali", workStyle: "remote" }, source: "quiz" }));
});

it.each([null, [], { inputs: "text" }, { inputs: { lovedPlaces: "Bali" } }, { inputs: { currentCity: {} } }, { inputs: { budgetRange: "invented" } }])("rejects malformed score input without saving: %j", async body => {
  expect((await score(request(body))).status).toBe(422);
  expect(m.put).not.toHaveBeenCalled();
});

it.each([null, {}, { runId: "" }, { runId, additionalInputs: { mustHaves: 3 } }])("rejects malformed refinement before reading or saving: %j", async body => {
  expect((await refine(request(body))).status).toBe(422);
  expect(m.get).not.toHaveBeenCalled();
  expect(m.put).not.toHaveBeenCalled();
});

it("strips raw profile prose and client entitlement fields before saving a new run", async () => {
  const response = await score(request({ inputs: { currentCity: "Bali", workStyle: "remote", chatgptReflection: "PRIVATE RAW PROFILE", unlocked: true }, source: "words" }));
  expect(response.status).toBe(200);
  expect(m.put.mock.calls[0][0].inputs).toEqual({ currentCity: "Bali", workStyle: "remote" });
  expect(JSON.stringify(await response.json())).not.toContain("PRIVATE RAW PROFILE");
});

it("refines supported answers without saving unrelated raw text", async () => {
  const response = await refine(request({ runId, additionalInputs: { healthcarePriority: "essential", profileText: "PRIVATE RAW PROFILE" } }));
  expect(response.status).toBe(200);
  expect(m.put.mock.calls[0][0].inputs).toEqual({ currentCity: "Bali", workStyle: "remote", healthcarePriority: "essential" });
  expect(m.put.mock.calls[0][0].runId).toBe(runId);
});

it("accepts every option currently offered by the quiz and refinement UI", async () => {
  const { QUIZ, DEEP_QUIZ } = await import("@/lib/quiz");
  const { scoringInputsSchema } = await import("@/lib/scoringRequestSchema");
  for (const question of [...QUIZ, ...DEEP_QUIZ]) {
    for (const option of question.options) {
      const inputs = { [question.key]: question.type === "multi" ? [option.value] : option.value };
      expect(scoringInputsSchema.parse(inputs)).toEqual(inputs);
    }
  }
});

it.each([{}, { currentCity: "Bali" }, { lifestyleMode: "rooted", lovedPlaces: ["Bali"] }, { taxSensitivity: "not-sensitive", healthcarePriority: "low" }])("does not create a generic neutral ranking without scoring preferences: %j", async inputs => {
  const response = await score(request({ inputs, source: "words" }));
  expect(response.status).toBe(422);
  expect((await response.json()).error).toContain("preference");
  expect(m.put).not.toHaveBeenCalled();
});

it("rejects preference-free refinement reconstruction without saving", async () => {
  m.get.mockResolvedValue(undefined);
  const response = await refine(request({ runId, inputs: { currentCity: "Bali" } }));
  expect(response.status).toBe(422);
  expect(m.put).not.toHaveBeenCalled();
});

it("accepts a new scoring preference supplied with refinement reconstruction", async () => {
  m.get.mockResolvedValue(undefined);
  const response = await refine(request({ runId, inputs: { currentCity: "Bali" }, additionalInputs: { healthcarePriority: "essential" } }));
  expect(response.status).toBe(200);
  expect(m.put.mock.calls[0][0].inputs.healthcarePriority).toBe("essential");
});

it("does not overwrite an existing ranking when refinement removes its last scoring preference", async () => {
  m.get.mockResolvedValue(buildScoredRun({ runId, createdAt: 1, inputs: { healthcarePriority: "essential" }, source: "quiz" }));
  const response = await refine(request({ runId, additionalInputs: { healthcarePriority: "low" } }));
  expect(response.status).toBe(422);
  expect(m.put).not.toHaveBeenCalled();
});

it("preserves the exact purchased snapshot when an older tax form requests a comparison", async () => {
  const old = buildScoredRun({runId, createdAt: 1, source:"quiz", inputs:{workStyle:"remote"}});
  old.scoringVersion = "prior";
  old.ranking[0].totalScore = 71;
  m.get.mockResolvedValue(old);
  m.unlocked.mockResolvedValue(true);
  const response = await refine(request({runId,additionalInputs:{
    annualIncomeBand:"50-100k", taxResidenceCountry:"Canada", taxSensitivity:"somewhat",
  }}));
  expect(response.status).toEqual(200);
  const {free} = await response.json();
  expect(free.taxComparison.currentCountry).toBe("Canada");
  expect(free.inputs.taxSensitivity).toBeUndefined();
  expect(free.scoringVersion).toBe("prior");
  expect(free.ranking).toBeUndefined();
  expect(m.put.mock.calls[0][0].ranking).toEqual(old.ranking);
});

it("blocks a stale pre-checkout tab from replacing a purchased ranking",async()=>{
  m.unlocked.mockResolvedValue(true);
  expect((await refine(request({runId,additionalInputs:{preferredClimate:"cold"}}))).status).toBe(409);
  expect(m.put).not.toHaveBeenCalled();
});
