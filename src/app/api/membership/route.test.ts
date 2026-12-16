import {beforeEach, afterEach, expect, it, vi} from "vitest";
import {POST} from "./route";
const m=vi.hoisted(()=>({rpc:vi.fn(),read:vi.fn(),session:vi.fn(),allow:vi.fn(),api:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@/lib/server/member",()=>({
  allow:m.allow,memberEmail:m.session,localRequest:()=>true,
  response:(data:unknown,status=200)=>Response.json(data,{status}),
}));
vi.mock("@/lib/supabase/server",()=>({getSupabaseAdmin:()=>({
  rpc:m.rpc,from:()=>({select:()=>({eq:()=>({eq:()=>({order:m.read})})})}),
})}));
const email="test+buyer@example.org";
const attrs={store_id:5,variant_id:6,test_mode:true,user_email:email,status:"active",
  updated_at:"2026-12-15T12:00:00Z",renews_at:"2099-01-01T00:00:00Z",ends_at:null};
const record=(patch={})=>({type:"subscriptions",id:"100",attributes:{...attrs,...patch}});
const post=(action:string)=>POST(new Request("http://localhost/api/membership",{
  method:"POST",body:JSON.stringify({action,email:"untrusted@example.org",confirm:true}),
}));
beforeEach(()=>{
  for(const [k,v] of Object.entries({
    VERCEL_ENV:"preview",FYP_MEMBER_MODE:"test",LEMONSQUEEZY_STORE_ID:"5",FYP_MEMBER_VARIANT:"6",
    FYP_MEMBER_API_KEY:"fixture",FYP_MEMBER_WEBHOOK_SECRET:"fixture",FYP_MEMBER_SALES:"enabled",
    FYP_MEMBER_TEST_ORIGIN:"http://localhost:4388",SESSION_SECRET:"fixture",RESEND_API_KEY:"fixture",
    FYP_SUPPORT_TO:"support@example.org",
  }))vi.stubEnv(k,v);
  vi.stubGlobal("fetch",m.api);
  m.session.mockResolvedValue(email);
  m.allow.mockResolvedValue(true);
  m.read.mockResolvedValue({data:[]});
  m.rpc.mockResolvedValue({data:true});
});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.resetAllMocks()});
it("repairs a missing confirmation only for the verified session and reads back the result",async()=>{
  vi.stubEnv("FYP_MEMBER_SALES","disabled");
  m.api.mockResolvedValueOnce(Response.json({data:[record()]}));
  m.read.mockResolvedValueOnce({data:[]}).mockResolvedValueOnce({data:[attrs]});
  expect(await (await post("restore")).json()).toEqual({active:true,found:true});
  const query=new URL(m.api.mock.calls[0][0]).searchParams;
  expect(query.get("filter[user_email]")).toBe(email);
  expect(query.get("filter[store_id]")).toBe("5");
  expect(query.get("filter[variant_id]")).toBe("6");
  expect(m.rpc).toHaveBeenCalledWith("member_sync",expect.objectContaining({address:email,testing:true,sub_id:"100"}));
});
it("does not replace a newer cancellation with a stale response",async()=>{
  m.api.mockResolvedValueOnce(Response.json({data:[record()]}));
  m.rpc.mockResolvedValue({data:false});
  m.read.mockResolvedValue({data:[{status:"cancelled",ends_at:"2020-01-01T00:00:00Z"}]});
  expect(await (await post("restore")).json()).toEqual({active:false,found:true});
});
it.each(["active","past_due","unpaid","paused","cancelled"])("blocks repeat checkout for a missing %s membership",async status=>{
  m.api.mockResolvedValueOnce(Response.json({data:[record({status})]}));
  m.read.mockResolvedValueOnce({data:[]}).mockResolvedValueOnce({data:[{...attrs,status}]});
  expect((await post("checkout")).status).toBe(409);
  expect(m.api).toHaveBeenCalledOnce();
});
it.each([{test_mode:false},{store_id:2},{variant_id:5},{user_email:"other@example.org"},{status:"invalid"}])("rejects unverified provider response %j",async patch=>{
  m.api.mockResolvedValueOnce(Response.json({data:[record(),record(patch)]}));
  expect((await post("checkout")).status).toBe(503);
  expect(m.rpc).not.toHaveBeenCalled();
  expect(m.api).toHaveBeenCalledOnce();
});
it("never sells on an incomplete response, failed lookup or database sync error",async()=>{
  m.api.mockResolvedValueOnce(Response.json({data:[],links:{next:"more"}}))
    .mockResolvedValueOnce(new Response(null,{status:503}))
    .mockResolvedValueOnce(Response.json({data:[record()]}));
  m.rpc.mockResolvedValueOnce({error:"offline"});
  for(let i=0;i<3;i++)expect((await post("checkout")).status).toBe(503);
  expect(m.api).toHaveBeenCalledTimes(3);
});
it("does not perform external lookups for anonymous or limited requests",async()=>{
  m.session.mockResolvedValueOnce(null);
  m.allow.mockResolvedValueOnce(false);
  expect((await post("restore")).status).toBe(401);
  expect((await post("restore")).status).toBe(429);
  expect(m.api).not.toHaveBeenCalled();
});
it("refreshes a stale checkout screen after an event arrived in another tab",async()=>{
  m.read.mockResolvedValueOnce({data:[attrs]});
  const result=await post("checkout");
  expect(result.status).toBe(409);
  expect(await result.json()).toEqual({existing:true});
  expect(m.api).not.toHaveBeenCalled();
});
it("refreshes the billing screen when the last subscription expired",async()=>{
  m.api.mockResolvedValueOnce(Response.json({data:[record({status:"expired"})]}));
  m.read.mockResolvedValueOnce({data:[attrs]}).mockResolvedValueOnce({data:[{status:"expired"}]});
  expect(await (await post("restore")).json()).toEqual({active:false,found:true});
});
it("opens exactly one checkout for a new customer",async()=>{
  const price={type:"prices",id:"7",attributes:{variant_id:6,category:"subscription",scheme:"standard",unit_price:999,renewal_interval_unit:"month",renewal_interval_quantity:1}};
  m.api.mockResolvedValueOnce(Response.json({data:[],meta:{page:{total:0}}}))
    .mockResolvedValueOnce(Response.json({data:[price]}))
    .mockResolvedValueOnce(Response.json({data:{type:"checkouts",attributes:{test_mode:true,store_id:5,variant_id:6,preview:{currency:"USD",subtotal:499},url:"https://example.lemonsqueezy.com/mock"}}}));
  expect((await post("checkout")).status).toBe(200);
  expect(m.api.mock.calls.map(c=>c[1].method)).toEqual(["GET","GET","POST"]);
});
