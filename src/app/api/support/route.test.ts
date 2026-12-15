import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const m=vi.hoisted(()=>({allow:vi.fn(),send:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@/lib/server/member",async importOriginal=>({
  ...await importOriginal<typeof import("@/lib/server/member")>(), allow:m.allow,
}));
vi.mock("@/lib/server/email",()=>({sendEmail:m.send}));
const send=(email="buyer@example.org",origin="https://example.org")=>POST(new Request("https://example.org/api/support",{
  method:"POST",headers:{origin,"content-type":"application/json"},
  body:JSON.stringify({email,message:"Help <b>please</b>",to:"other@example.org",subject:"override"}),
}));
beforeEach(()=>{
  vi.stubEnv("FYP_SUPPORT_TO","owner@example.org");
  m.allow.mockResolvedValue(true);
  m.send.mockResolvedValue(true);
});
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks()});

it("keeps support in the owner's inbox with distinct subjects and the customer's reply address",async()=>{
  const first=await (await send()).json();
  const second=await (await send("second@example.org")).json();
  expect(first.reference).toMatch(/^[A-F0-9]{8}$/);
  expect(second.reference).not.toEqual(first.reference);
  expect(JSON.stringify(first)).not.toContain("owner@example.org");
  expect(m.send).toHaveBeenNthCalledWith(1,expect.objectContaining({
    to:"owner@example.org",replyTo:"buyer@example.org",
    subject:"Find Your Place · customer support #"+first.reference,
    html:expect.stringContaining("&lt;b&gt;please&lt;/b&gt;"),
  }));
  expect(m.send).toHaveBeenNthCalledWith(2,expect.objectContaining({replyTo:"second@example.org"}));
});
it("does not confirm failed messages or accept arbitrary reply headers",async()=>{
  expect((await send("buyer@example.org\r\ncc:other@example.org")).status).toBe(400);
  expect((await send("buyer@example.org","https://external.example.org")).status).toBe(403);
  m.allow.mockResolvedValueOnce(false);
  expect((await send()).status).toBe(429);
  expect(m.send).not.toHaveBeenCalled();
  m.send.mockResolvedValueOnce(false);
  const result=await send();
  expect(result.status).toBe(503);
  expect(await result.json()).toEqual({ok:false});
});
