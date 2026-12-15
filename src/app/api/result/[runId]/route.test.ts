import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), unlocked: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/runStore", () => ({ getRun: m.get, putRun: m.put, getUnlock: m.unlocked }));
import { GET, POST } from "./route";
import { buildScoredRun } from "@/lib/buildRun";
const runId = "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd";
const ctx = { params: Promise.resolve({ runId }) };
const request = (body: unknown) => new NextRequest("http://localhost/api/result/test", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => { vi.resetAllMocks(); m.unlocked.mockResolvedValue(false); });
it.each([{ inputs: { lovedPlaces: "Bali" } }, { inputs: [] }, { inputs: { currentCity: "Bali" } }])("rejects invalid or uninformative reconstruction: %j", async body => {
  const response = await POST(request(body), ctx);
  expect(response.status).toBe(422);
  expect(m.put).not.toHaveBeenCalled();
});
it("strips raw biography and cannot unlock through client flags", async () => {
  const response = await POST(request({ inputs: { workStyle: "remote", chatgptReflection: "PRIVATE BIOGRAPHY", unlocked: true }, unlocked: true }), ctx);
  expect(response.status).toBe(200);
  expect(m.put.mock.calls[0][0].inputs).toEqual({ workStyle: "remote" });
  const body = await response.json();
  expect(body.unlocked).toBe(false);
  expect(body.locked).toBeUndefined();
  expect(JSON.stringify(body)).not.toContain("PRIVATE BIOGRAPHY");
});
it("preserves paid persisted results when browser inputs are absent", async () => {
  m.get.mockResolvedValue(buildScoredRun({ runId, createdAt: 1, inputs: { workStyle: "remote" }, source: "quiz" }));
  m.unlocked.mockResolvedValue({ amountCents: 0 });
  const response = await POST(request({ inputs: null }), ctx);
  const body = await response.json();
  expect(body.amountCents).toBe(0);
  expect(body.locked.ranking).toHaveLength(250);
  expect(m.put).not.toHaveBeenCalled();
});
it("rejects an invalid path ID before looking up results", async () => {
  const response = await GET(new NextRequest("http://localhost/api/result/invalid"), { params: Promise.resolve({ runId: "invalid" }) });
  expect(response.status).toBe(422);
  expect(m.get).not.toHaveBeenCalled();
});
