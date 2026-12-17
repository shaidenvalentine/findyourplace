import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { sendCapiEvent } from "@/lib/server/metaCapi";
import { POST } from "@/app/api/meta/capi/route";
import { track } from "@/lib/analytics";

vi.mock("server-only", () => ({}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("keeps private results events first-party even with a pixel already loaded", () => {
  const sendBeacon = vi.fn(), fbq = vi.fn();
  vi.stubGlobal("navigator", {sendBeacon});
  vi.stubGlobal("window", {location:{pathname:"/results/private-id",search:""},fbq});
  track("checkout_start",{runId:"private-id"});
  expect(fbq).not.toHaveBeenCalled();
  expect(sendBeacon.mock.calls.map(call => call[0])).toEqual(["/api/track"]);
});

it("rejects a browser purchase and keeps the verified purchase ID stable and opaque",async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID","123");
  vi.stubEnv("META_CAPI_TOKEN","local");
  const e = {event:"purchase" as const,eventId:"purchase_private-id"};
  const res = await POST(new NextRequest("http://localhost/api/meta/capi",{method:"POST",body:JSON.stringify(e)}));
  expect(res.status).toBe(400);
  expect(send).not.toHaveBeenCalled();
  await sendCapiEvent(e);
  await sendCapiEvent(e);
  const ids = send.mock.calls.map(args => JSON.parse(args[1].body).data[0].event_id);
  expect(ids[0]).toMatch(/^[a-f0-9]{64}$/);
  expect(ids[1]).toBe(ids[0]);
});

it.each([true, false])("sends the same JSON only once when beacon accepts a request (%s)", accepted => {
  const sendBeacon = vi.fn(() => accepted);
  const fallback = vi.fn().mockResolvedValue(new Response());
  vi.stubGlobal("navigator", {sendBeacon});
  vi.stubGlobal("fetch", fallback);
  vi.stubGlobal("window", {location:{pathname:"/results/private-id",search:"?utm_source=ig&fbclid=discard"}});
  track("checkout_start", {runId:"private-id"});
  expect(sendBeacon).toHaveBeenCalledTimes(1);
  const [url, body] = vi.mocked(navigator.sendBeacon).mock.calls[0];
  expect(url).toBe("/api/track");
  expect(typeof body).toBe("string");
  expect(JSON.parse(String(body))).toMatchObject({name:"checkout_start",path:"/results",source:"instagram"});
  expect(String(body)).not.toContain("discard");
  if (accepted) expect(fallback).not.toHaveBeenCalled();
  else expect(fallback).toHaveBeenCalledWith(url, expect.objectContaining({body,keepalive:true}));
});
