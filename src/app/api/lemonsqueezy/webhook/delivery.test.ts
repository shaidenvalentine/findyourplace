import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";
import { GET as download } from "../../result/[runId]/download/route";
import { GET } from "../../result/[runId]/route";
import { putRun } from "@/lib/server/runStore";
import { buildScoredRun } from "@/lib/buildRun";

vi.mock("server-only", () => ({}));
const mock = vi.hoisted(() => ({ email: vi.fn(), db: vi.fn(), purchase: vi.fn() }));
vi.mock("@/lib/server/email", () => ({ sendEmail: mock.email }));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: mock.db }));
vi.mock("@/lib/server/metaCapi", () => ({ sendCapiEvent: mock.purchase }));
vi.mock("@/lib/creators/store", () => ({ getCreatorStore: vi.fn() }));

const runId = "bb79dd74-80f9-4053-8bf0-85b8eea6a1cd";
const secret = "local-fixture-only";
beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv("LEMONSQUEEZY_WEBHOOK_SECRET", secret);
  vi.stubEnv("LEMONSQUEEZY_STORE_ID", "10");
  vi.stubEnv("LEMONSQUEEZY_VARIANT_ID", "20");
  mock.email.mockResolvedValue(true);
  // Only external storage and email transport are simulated.
  const rows = new Map<string, unknown>();
  mock.db.mockReturnValue({
    from(table: string) {
      return {
        upsert(row: { id?: string; run_id?: string }) {
          if (table === "result_delivery" && rows.has(table + row.run_id)) return { error: null };
          rows.set(table + (row.id ?? row.run_id), structuredClone(row));
          return { error: null };
        },
        update: (patch: object) => ({ eq: (_: string, id: string) => ({ eq: () => {
          Object.assign(rows.get(table + id) as object, patch);
          return { error: null };
        } }) }),
        select: () => ({ eq: (_: string, id: string) => ({
          single: () => ({ data: rows.get(table + id), error: null }),
          maybeSingle: () => ({ data: rows.get(table + id), error: null }),
        }) }),
      };
    },
  });
  await putRun(buildScoredRun({ runId, source: "words", createdAt: 100,
    inputs: { preferredClimate: "tropical", beachMountain: "beach", workStyle: "remote" } }));
});
afterEach(() => vi.unstubAllEnvs());
async function read() {
  const response = await GET(new NextRequest("http://localhost/api/result/" + runId + "?unlocked=1"),
    { params: Promise.resolve({ runId }) });
  return response.json();
}
it.each([["pending", 0], ["paid", 0], ["paid", 2900]] as const)(
  "delivers the saved result after a signed %s order for %i cents", async (status, total) => {
    const file = () => download(new Request("http://localhost/download?unlocked=1"), { params: Promise.resolve({ runId }) });
    expect((await file()).status).toBe(404);
    const before = await read();
    expect(before.unlocked).toBe(false);
    expect(before.locked).toBeUndefined();
    expect(before.free.topTease.preview.dimensions.length).toBeGreaterThan(0);
    const body = JSON.stringify({ meta: { event_name: "order_created", custom_data: { run_id: runId } },
      data: { id: "123", attributes: { status, total, user_email: "Buyer@Example.org", test_mode: false, store_id: 10,
        first_order_item: { variant_id: 20 } } } });
    const signature = createHmac("sha256", secret).update(body).digest("hex");
    const send = (sig: string) => POST(new NextRequest("http://localhost/api/lemonsqueezy/webhook",
      { method: "POST", headers: { "x-signature": sig }, body }));
    expect((await send("invalid")).status).toBe(400);
    expect((await read()).unlocked).toBe(false);
    expect((await send(signature)).status).toBe(200);
    const after = await read();
    expect(after.unlocked).toBe(true);
    expect(after.free).toEqual(before.free);
    expect(after.amountCents).toBe(total);
    expect(after.locked.ranking).toHaveLength(250);
    const top = after.locked.ranking[0];
    expect(top.totalScore).toBe(before.free.topTease.score);
    expect(JSON.stringify(before.free.topTease.preview)).not.toContain(top.name);
    expect(mock.purchase).toHaveBeenCalledTimes(total === 0 ? 0 : 1);
    expect((await send(signature)).status).toBe(200);
    expect(await read()).toEqual(after);
    expect(mock.email).toHaveBeenCalledTimes(1);
    expect(mock.email.mock.calls[0][0].text).toContain("https://www.findyourplace.app/support");
    const report = await file();
    expect(report.headers.get("content-disposition")).toContain("attachment");
    const contents = await report.text();
    expect(contents).toContain(top.name);
    expect(contents).toContain("250. ");
    expect(contents).not.toContain(runId);
    expect(mock.email).toHaveBeenCalledWith(expect.objectContaining({
      to: "buyer@example.org", report: contents, key: "results-ls_123",
      text: expect.stringContaining("/results/" + runId),
      html: expect.stringContaining('href="https://www.findyourplace.app/support"'),
    }));
  });
