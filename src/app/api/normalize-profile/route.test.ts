import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import { rankLocationsV2 } from "@/lib/match/engine";
import { LOCATIONS } from "@/data/locations";

const profileText = "I work remotely. Healthcare is nice to have. Airport access is important. I love beaches.";
const request = (body: unknown = { profileText, currentCity: "Bali" }) => new NextRequest("http://localhost/api/normalize-profile", { method: "POST", body: JSON.stringify(body) });
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "synthetic-test-key");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("returns reviewed structured signals without retaining raw model fields", async () => {
  fetchMock.mockResolvedValue(Response.json({ content: [{ text: JSON.stringify({ healthcarePriority: "nice", profileText, currentCity: "Invented", unlocked: true }) }] }));
  const response = await POST(request());
  const body = await response.json();
  expect(response.status).toBe(200);
  expect(body.usedModel).toBe(true);
  expect(body.inputs).toEqual({ healthcarePriority: "nice", currentCity: "Bali" });
  expect(JSON.stringify(body)).not.toContain(profileText);
  expect(JSON.stringify(body)).not.toContain("unlocked");
});

it.each([
  { content: [{ text: '{"healthcarePriority":"invented"}' }] },
  { content: [{ text: "not JSON" }] },
  { content: [] },
])("falls back to usable matching inputs for malformed model output: %j", async modelResponse => {
  fetchMock.mockResolvedValue(Response.json(modelResponse));
  const body = await (await POST(request())).json();
  expect(body.usedModel).toBe(false);
  expect(body.inputs).toMatchObject({ healthcarePriority: "nice", airportImportance: "important", beachMountain: "beach", workStyle: "remote" });
  const ranking = rankLocationsV2(LOCATIONS, body.inputs);
  expect(ranking).toHaveLength(250);
  expect(new Set(ranking.map(r => r.displayScore)).size).toBeGreaterThan(1);
  expect(JSON.stringify(body)).not.toContain(profileText);
});

it("finishes with fallback inputs when model request reaches its timeout", async () => {
  vi.useFakeTimers();
  fetchMock.mockImplementation((_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
  }));
  const pending = POST(request());
  await vi.advanceTimersByTimeAsync(9001);
  const body = await (await pending).json();
  expect(body.usedModel).toBe(false);
  expect(body.inputs.healthcarePriority).toBe("nice");
  expect(vi.getTimerCount()).toBe(0);
});

it("rejects invalid input before calling the model", async () => {
  expect((await POST(request(null))).status).toBe(422);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("uses the local fallback without sending profile text when no model is configured", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  const body = await (await POST(request())).json();
  expect(body.usedModel).toBe(false);
  expect(body.inputs.healthcarePriority).toBe("nice");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("keeps unrelated food and profession cues from changing any fallback ranking", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  const base = "I work remotely and want four distinct seasons. I need a quiet city.";
  const normalize = async (text: string) => (await POST(request({ profileText: text, currentCity: "Lisbon" }))).json();
  const clean = await normalize(base);
  const mixed = await normalize(base + " I work in tropical medicine. I like cold brew and Mediterranean food.");
  expect(mixed.inputs.preferredClimate).toBe("temperate");
  expect(mixed.readback).toEqual(clean.readback);
  const scores = (inputs: Parameters<typeof rankLocationsV2>[1]) =>
    rankLocationsV2(LOCATIONS, inputs).map(({ location, displayScore }) => [location.id, displayScore]);
  expect(scores(mixed.inputs)).toEqual(scores(clean.inputs));
  expect(fetchMock).not.toHaveBeenCalled();
});

it("preserves the tropical beach signal in the written funnel", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  const text = "I work remotely and I like a quiet tropical beach with a tight budget.";
  const body = await (await POST(request({ profileText: text, currentCity: "Lisbon" }))).json();
  expect(body.inputs).toMatchObject({ preferredClimate: "tropical", beachMountain: "beach", budgetRange: "budget" });
});

it("keeps an explicit geographic veto even if model extraction invents a different one", async()=>{
  fetchMock.mockResolvedValue(Response.json({content:[{text:JSON.stringify({workStyle:"remote",excludedPlaces:["France"]})}]}));
  const res=await POST(request({profileText:"I work remotely. I love the beach. I want to avoid Vietnam.",currentCity:"London"}));
  const data=await res.json();
  expect(data.usedModel).toBe(true);
  expect(data.inputs.excludedPlaces).toEqual(["Vietnam"]);
});
