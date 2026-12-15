import { afterEach, expect, it, vi } from "vitest";
import { getAnalyticsStore } from "./store";
import { revenueSummary } from "@/lib/admin/insights";

afterEach(() => {
  Reflect.deleteProperty(globalThis, "__fypAnalyticsStore");
});
const mock = vi.hoisted(() => ({ admin: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: mock.admin }));

it("counts a paid unlock without a browser beacon and ignores free receipt views", async () => {
  const now = new Date().toISOString();
  const rows = [{ run_id: "paid", amount_cents: 3162, unlocked_at: now },
    { run_id: "test", amount_cents: 0, unlocked_at: now },
    { run_id: "unknown", amount_cents: null, unlocked_at: now }];
  const events = ["a", "b"].map(session_id => ({
    session_id, run_id: "test", name: "purchase", created_at: now,
  }));
  mock.admin.mockReturnValue({ from(table: string) {
    let paidOnly = false;
    return {
      select() { return this; }, gte() { return this; }, lte() {return this;}, order() {return this;},
      range() { return { data: events, count: events.length }; },
      gt(column: string, value: number) {
        paidOnly = column === "amount_cents" && value === 0;
        return this;
      },
      limit() {
        if (table === "analytics_events") return { data: events };
        if (table === "unlocked_results") return { data: paidOnly ? rows.slice(0, 1) : rows };
        return { data: [] };
      },
    };
  } });
  const overview = await getAnalyticsStore().overview(30);
  expect(overview.revenue).toEqual({ totalCents: 3162, unlocks: 1, aovCents: 3162 });
  expect(overview.byDay[0].purchases).toBe(1);
  expect(await revenueSummary()).toMatchObject({ unlocksTotal: 1, unlocks30: 1, aovCents: 3162 });
});

it("measures ordered transitions per browser even with direct entries and repeat visits", async () => {
  const events = [
    ["quiz_complete", "direct", 5], ["quiz_start", "one", 1], ["quiz_complete", "one", 4],
    ["quiz_complete", "two", 1], ["quiz_start", "two", 2], ["quiz_complete", "one", 5],
    ["quiz_complete", null, 4], ["checkout_start", "one", 6],
  ].map(([name,session_id,sec]) => ({
    name, session_id, run_id:"paid", created_at: new Date(Number(sec)*1000).toISOString(),
  }));
  mock.admin.mockReturnValue({ from(table: string) {
    return {
      select() { return this; }, gte() { return this; }, lte() {return this;}, order() {return this;},
      range() { return {data: events, count: events.length}; },
      gt() { return this; }, limit() {
        return { data: table === "unlocked_results" ?
          [{ run_id:"paid", amount_cents:2900, unlocked_at:new Date(5000).toISOString() }] : [] };
      },
    };
  } });
  const overview = await getAnalyticsStore().overview(30);
  expect(overview.rates.startToComplete).toBe(50);
  expect(overview.funnel.find(row => row.name === "quiz_complete")?.fromPrevious).toBe(50);
  expect(overview.revenue.unlocks).toBe(1);
  expect(overview.rates.overall).toBe(0);
});
