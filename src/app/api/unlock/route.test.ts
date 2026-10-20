import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), unlock: vi.fn(), configured: vi.fn(), creators: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/runStore", () => ({ getRun: m.get, putRun: m.put, markUnlocked: m.unlock }));
vi.mock("@/lib/pricing", () => ({ isPaymentConfigured: m.configured, PRICE_CENTS: 2900 }));
vi.mock("@/lib/creators/store", () => ({ getCreatorStore: m.creators }));
import { POST } from "./route";
const runId = "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd";
const request = (body: unknown) => new NextRequest("http://localhost/api/unlock", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("NODE_ENV", "development"); });
afterEach(() => vi.unstubAllEnvs());
it.each(["production", "payment"])("blocks dev unlock when %s is active before reading storage", async mode => {
  if (mode === "production") vi.stubEnv("NODE_ENV", "production");
  else m.configured.mockReturnValue(true);
  expect((await POST(request({ runId }))).status).toBe(403);
  expect(m.get).not.toHaveBeenCalled();
  expect(m.unlock).not.toHaveBeenCalled();
});
it.each([null, {}, { runId: "invalid" }, { runId, inputs: { lovedPlaces: 42 } }, { runId, inputs: {} }])("does not unlock malformed or neutral recovery requests: %j", async body => {
  expect((await POST(request(body))).status).toBe(422);
  expect(m.unlock).not.toHaveBeenCalled();
  expect(m.put).not.toHaveBeenCalled();
});
it("strips raw biography when reconstructing a local test result", async () => {
  expect((await POST(request({ runId, inputs: { workStyle: "remote", profileText: "PRIVATE" } }))).status).toBe(200);
  expect(m.put.mock.calls[0][0].inputs).toEqual({ workStyle: "remote" });
});
it("does not record a real sale or creator commission for a simulated unlock", async () => {
  m.get.mockResolvedValue({ runId, creatorId: "creator" });
  m.creators.mockReturnValue({ getCreatorById: async () => ({ id: "creator", revSharePct: 30 }), recordConversion: vi.fn() });
  expect((await POST(request({ runId, inputs: null }))).status).toBe(200);
  expect(m.unlock).toHaveBeenCalledWith(runId, { amountCents: 0 });
  expect(m.creators).not.toHaveBeenCalled();
});
