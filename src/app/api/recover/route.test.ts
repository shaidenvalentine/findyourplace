import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { POST } from "./route";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), select: vi.fn(), send: vi.fn(), remove: vi.fn(), eq: vi.fn() }));
const auth = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock("@/lib/server/member",()=>({allow:async()=>true,localRequest:()=>true,startSession:auth.start}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/email", () => ({ sendEmail: mocks.send, isEmailConfigured: () => true }));
vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAdmin: () => ({ rpc: mocks.rpc, from: () => ({ select: mocks.select, delete: mocks.remove }) }),
}));
beforeEach(() => {
  vi.resetAllMocks();
  mocks.remove.mockReturnValue({eq:mocks.eq});
  mocks.eq.mockReturnValue({eq:mocks.eq});
  vi.stubEnv("SESSION_SECRET", "synthetic-test-secret");
});
afterEach(() => vi.unstubAllEnvs());
const email = "test@example.org";
const post = (code?: string) => POST(new Request("http://localhost/api/recover", {
  method: "POST", body: JSON.stringify({ email: "  Test@Example.org ", code }),
}));
it("gives the same response for missing, throttled and eligible addresses", async () => {
  mocks.rpc.mockResolvedValueOnce({ data: false }).mockResolvedValueOnce({ data: true });
  mocks.send.mockResolvedValue(true);
  const a = await post();
  const b = await post();
  expect(a.status).toBe(202);
  expect(b.status).toBe(a.status);
  expect(await a.text()).toBe(await b.text());
  expect(mocks.select).not.toHaveBeenCalled();
  expect(mocks.remove).not.toHaveBeenCalled();
  expect(mocks.send).toHaveBeenCalledOnce();
  const message = mocks.send.mock.calls[0][0];
  expect(message.to).toBe(email);
  expect(message.text).toContain("https://www.findyourplace.app/support");
  expect(message.html).toContain('href="https://www.findyourplace.app/support"');
  const code = message.text.match(/\b\d{8}\b/)[0];
  const proof = createHmac("sha256", "synthetic-test-secret").update(JSON.stringify(["results", email, code])).digest("hex");
  expect(mocks.rpc).toHaveBeenLastCalledWith("issue_member_code", { address: email, proof });
});
it("reports a failed delivery and only retires the failed code", async () => {
  mocks.rpc.mockResolvedValue({data:true});
  mocks.send.mockResolvedValue(false);
  expect((await post()).status).toBe(503);
  expect(mocks.eq).toHaveBeenCalledWith("email",email);
  expect(mocks.eq).toHaveBeenCalledWith("digest",expect.stringMatching(/^[a-f0-9]{64}$/));
});
it("never implies the inbox has a code when issuing it failed", async () => {
  mocks.rpc.mockResolvedValue({error:"unavailable"});
  expect((await post()).status).toBe(503);
  expect(mocks.send).not.toHaveBeenCalled();
});
it("does not read results for invalid, expired or consumed codes", async () => {
  mocks.rpc.mockResolvedValue({ data: false });
  expect((await post("abcd")).status).toBe(400);
  expect((await post("11111111")).status).toBe(403);
  expect(mocks.select).not.toHaveBeenCalled();
});
it("creates a session only for the address that consumed the code",async()=>{
  mocks.rpc.mockResolvedValue({data:true});
  auth.start.mockResolvedValue(true);
  const res=await post("12345678");
  expect(res.status).toBe(200);
  expect(auth.start).toHaveBeenCalledWith(email);
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect(mocks.select).not.toHaveBeenCalled();
});
