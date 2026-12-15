import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ unlocked: vi.fn(), db: vi.fn(), get: vi.fn(), put: vi.fn(), provider: vi.fn(), checkout: vi.fn(), build: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: m.db }));
vi.mock("@/lib/server/runStore", () => ({ isUnlocked: m.unlocked, getRun: m.get, putRun: m.put }));
vi.mock("@/lib/pricing", () => ({ activePaymentProvider: m.provider, PRICE_CENTS: 2900, CURRENCY: "usd" }));
vi.mock("@/lib/server/lemonsqueezy", () => ({ createLemonCheckout: m.checkout }));
vi.mock("@/lib/buildRun", () => ({ buildScoredRun: m.build }));
import { POST } from "./route";
const request = () => new NextRequest("https://findyourplace.app/api/checkout", { method: "POST", body: JSON.stringify({ runId: "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd", inputs: { workStyle: "remote" } }) });
beforeEach(() => {
  vi.resetAllMocks(); m.provider.mockReturnValue("lemonsqueezy"); m.db.mockReturnValue({});
  m.get.mockResolvedValue({ runId: "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd" }); m.checkout.mockResolvedValue("https://checkout.example/test");
});
afterEach(() => vi.unstubAllEnvs());
it("does not sell an unlocked result again", async () => {
  m.unlocked.mockResolvedValue(true);
  expect(await (await POST(request())).json()).toEqual({ mode: "already-unlocked" });
  expect(m.checkout).not.toHaveBeenCalled();
});
it("blocks checkout if access cannot be checked", async () => {
  m.unlocked.mockRejectedValue(new Error("offline"));
  expect((await POST(request())).status).toBe(503);
  expect(m.checkout).not.toHaveBeenCalled();
});
it("blocks real checkout without durable storage", async () => {
  m.db.mockReturnValue(null);
  expect((await POST(request())).status).toBe(503); expect(m.checkout).not.toHaveBeenCalled();
});
it("blocks checkout on database read failure", async () => {
  m.get.mockRejectedValue(new Error("offline"));
  expect((await POST(request())).status).toBe(503); expect(m.checkout).not.toHaveBeenCalled();
});
it("blocks checkout when rebuilt results cannot be saved", async () => {
  m.get.mockResolvedValue(undefined); m.put.mockRejectedValue(new Error("offline"));
  expect((await POST(request())).status).toBe(503); expect(m.checkout).not.toHaveBeenCalled();
});
it("starts checkout for a persisted result", async () => {
  expect((await POST(request())).status).toBe(200); expect(m.checkout).toHaveBeenCalledOnce();
});
it("pauses new sales if the production results sender is missing", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("RESEND_API_KEY", "");
  expect((await POST(request())).status).toBe(503);
  expect(m.checkout).not.toHaveBeenCalled();
});
it("disables production dev checkout", async () => {
  m.provider.mockReturnValue("dev"); vi.stubEnv("NODE_ENV", "production");
  expect((await POST(request())).status).toBe(503);
});
it("ignores a forged Origin when creating the private return link", async () => {
  await POST(new NextRequest("https://findyourplace.app/api/checkout", {
    method: "POST", headers: { origin: "https://attacker.example" },
    body: JSON.stringify({ runId: "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd" }),
  }));
  expect(m.checkout).toHaveBeenCalledWith(expect.objectContaining({
    redirectUrl: "https://findyourplace.app/results/bb79dd74-80f9-4053-8bf0-85b8eea6a1cd?unlocked=1",
  }));
});

it.each([null, {}, { runId: "../private" }, { runId: "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd", email: "not-an-email" }, { runId: "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd", inputs: { lovedPlaces: "Bali" } }])("rejects invalid checkout input before storage or payment calls: %j", async body => {
  const response = await POST(new NextRequest("https://findyourplace.app/api/checkout", { method: "POST", body: JSON.stringify(body) }));
  expect(response.status).toBe(422);
  expect(m.get).not.toHaveBeenCalled();
  expect(m.put).not.toHaveBeenCalled();
  expect(m.checkout).not.toHaveBeenCalled();
});

it("strips raw profile text before rebuilding checkout results", async () => {
  m.get.mockResolvedValue(undefined);
  const response = await POST(new NextRequest("https://findyourplace.app/api/checkout", {
    method: "POST", body: JSON.stringify({ runId: "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd", inputs: { workStyle: "remote", chatgptReflection: "PRIVATE BIOGRAPHY", unlocked: true } }),
  }));
  expect(response.status).toBe(200);
  expect(m.build).toHaveBeenCalledWith(expect.objectContaining({ inputs: { workStyle: "remote" } }));
});

it("allows a persisted run to check out without the browser's cached inputs", async () => {
  const response = await POST(new NextRequest("https://findyourplace.app/api/checkout", {
    method: "POST", body: JSON.stringify({ runId: "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd", email: "synthetic@example.com", inputs: null }),
  }));
  expect(response.status).toBe(200);
  expect(m.build).not.toHaveBeenCalled();
  expect(m.checkout).toHaveBeenCalledOnce();
});

it("does not sell a reconstructed ranking without any scoring preferences", async () => {
  m.get.mockResolvedValue(undefined);
  const response = await POST(new NextRequest("https://findyourplace.app/api/checkout", {
    method: "POST", body: JSON.stringify({ runId: "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd", inputs: { currentCity: "Bali" } }),
  }));
  expect(response.status).toBe(422);
  expect(m.build).not.toHaveBeenCalled();
  expect(m.put).not.toHaveBeenCalled();
  expect(m.checkout).not.toHaveBeenCalled();
});
