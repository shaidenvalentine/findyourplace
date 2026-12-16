import { createHmac } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { accountReturn, accessible, checkout, config, offerOpen, portal, receiveSubscription } from "./membership";

it("keeps test receipt links off the production site",()=>{
  vi.stubEnv("FYP_MEMBER_TEST_ORIGIN","https://www.findyourplace.app");
  expect(accountReturn(true)).toBeNull();
  vi.stubEnv("FYP_MEMBER_TEST_ORIGIN","https://staging.example.org");
  expect(accountReturn(true)).toBe("https://staging.example.org/dashboard?return=1");
  expect(accountReturn(false)).toBe("https://www.findyourplace.app/dashboard?return=1");
});
const rpc=vi.hoisted(()=>vi.fn());
vi.mock("server-only",()=>({}));
vi.mock("@/lib/supabase/server",()=>({getSupabaseAdmin:()=>({rpc})}));
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.resetAllMocks();});
const c={store:"1",variant:"2",price:"3",key:"fixture",secret:"fixture",sandbox:true};
it("keeps billing configured but checkout closed while enrollment is on hold",()=>{
  for(const [key,value] of Object.entries({
    FYP_MEMBER_MODE:"live", FYP_MEMBER_VARIANT:c.variant, LEMONSQUEEZY_STORE_ID:c.store,
    LEMONSQUEEZY_VARIANT_ID:"10", LEMONSQUEEZY_WEBHOOK_SECRET:c.secret, LEMONSQUEEZY_API_KEY:c.key,
    FYP_SUPPORT_TO:"support@example.org", RESEND_API_KEY:"fixture", SESSION_SECRET:"fixture",
    VERCEL_ENV:"production", FYP_MEMBER_SALES:"disabled"
  })) vi.stubEnv(key,value);
  expect(config()?.sandbox).toBe(false);
  expect(offerOpen()).toBe(false);
  vi.stubEnv("FYP_MEMBER_SALES","enabled");
  expect(offerOpen()).toBe(true);
  vi.stubEnv("RESEND_API_KEY","");
  expect(offerOpen()).toBe(false);
  vi.stubEnv("RESEND_API_KEY","fixture");
  vi.stubEnv("FYP_SUPPORT_TO","invalid");
  expect(offerOpen()).toBe(false);
  vi.stubEnv("FYP_SUPPORT_TO","support@example.org");
  vi.stubEnv("VERCEL_ENV","preview");
  expect(config()).toBeNull();
  expect(offerOpen()).toBe(false);
});

it("never reuses live credentials for sandbox billing or opens test billing on production",()=>{
  vi.stubEnv("FYP_MEMBER_MODE","test");
  vi.stubEnv("FYP_MEMBER_VARIANT",c.variant);
  vi.stubEnv("LEMONSQUEEZY_STORE_ID",c.store);
  vi.stubEnv("LEMONSQUEEZY_API_KEY","live-fixture");
  vi.stubEnv("LEMONSQUEEZY_WEBHOOK_SECRET","live-fixture");
  vi.stubEnv("FYP_MEMBER_API_KEY","");
  vi.stubEnv("FYP_MEMBER_WEBHOOK_SECRET","");
  vi.stubEnv("VERCEL_ENV","preview");
  expect(config()).toBeNull();
  vi.stubEnv("FYP_MEMBER_API_KEY",c.key);
  vi.stubEnv("FYP_MEMBER_WEBHOOK_SECRET",c.secret);
  expect(config()?.sandbox).toBe(true);
  vi.stubEnv("VERCEL_ENV","production");
  expect(config()).toBeNull();
});

const future="2027-03-01T00:00:00Z";
const base={subscription_id:"9",ends_at:future,renews_at:future};
const at=Date.parse("2027-02-01T00:00:00Z");
it("limits access to active or cancelled but still paid periods",()=>{
  for(const status of ["unpaid","expired","past_due","paused","on_trial"])expect(accessible({...base,status},at)).toBe(false);
  for(const status of ["active","cancelled"]){
    expect(accessible({...base,status},at)).toBe(true);
    expect(accessible({...base,status},Date.parse(future))).toBe(false);
  }
  expect(accessible({...base,status:"cancelled",ends_at:null},at)).toBe(false);
});
const attrs={status:"active",store_id:1,variant_id:2,test_mode:true,user_email:"Member@example.org",updated_at:future,renews_at:future,ends_at:null};
const event=(a:object)=>JSON.stringify({meta:{event_name:"subscription_updated"},data:{type:"subscriptions",id:"9",attributes:{...attrs,...a}}});
const sign=(raw:string)=>createHmac("sha256",c.secret).update(raw).digest("hex");
it("requires a matching signature, event, mode, store and subscription variant",async()=>{
  expect(await receiveSubscription(event({}),"bad",c)).toBe(401);
  for(const fields of [{store_id:2},{variant_id:1},{test_mode:false}]){
    const raw=event(fields);
    expect(await receiveSubscription(raw,sign(raw),c)).toBe(200);
  }
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({error:"offline"}).mockResolvedValueOnce({data:true});
  const raw=event({});
  expect(await receiveSubscription(raw,sign(raw),c)).toBe(503);
  expect(await receiveSubscription(raw,sign(raw),c)).toBe(200);
  expect(rpc).toHaveBeenCalledWith("member_sync",expect.objectContaining({address:"member@example.org",testing:true,sub_id:"9"}));
});
it("blocks another customer's portal and external redirects",async()=>{
  const api=vi.fn();
  vi.stubGlobal("fetch",api);
  const mock=(url:string)=>api.mockResolvedValueOnce(Response.json(JSON.parse(event({urls:{customer_portal:url}}))));
  mock("https://store.lemonsqueezy.com/billing");
  await expect(portal(c,"other@example.org","9")).rejects.toThrow();
  mock("https://example.org/billing");
  await expect(portal(c,"member@example.org","9")).rejects.toThrow();
  mock("https://store.lemonsqueezy.com/billing");
  expect(await portal(c,"member@example.org","9")).toMatch(/lemonsqueezy/);
});
it("refuses an annual, trial, incorrect or one-time offer before creating a checkout",async()=>{
  const api=vi.fn();
  vi.stubGlobal("fetch",api);
  for(const diff of [{unit_price:1999},{trial_interval_unit:"day"},{setup_fee_enabled:true},{renewal_interval_unit:"year"},{category:"one_time"}]){
    api.mockResolvedValueOnce(Response.json({data:[{id:"3",type:"prices",attributes:{
      variant_id:2,unit_price:999,category:"subscription",scheme:"standard",renewal_interval_unit:"month",renewal_interval_quantity:1,...diff,
    }}]}));
    await expect(checkout(c,"a@example.org")).rejects.toThrow();
  }
  expect(rpc).not.toHaveBeenCalled();
});

it("uses only the newest variant price when Lemon retains an older one-time price", async()=>{
  const api=vi.fn();
  vi.stubGlobal("fetch",api);
  const current={type:"prices",id:"3",attributes:{variant_id:2,unit_price:999,category:"subscription",scheme:"standard",
    renewal_interval_unit:"month",renewal_interval_quantity:1,created_at:"2026-12-15T11:01:00Z"}};
  const old={type:"prices",id:"1",attributes:{...current.attributes,category:"one_time",created_at:"2026-12-15T11:00:00Z"}};
  const history=(rows:unknown[])=>Response.json({data:rows,meta:{page:{total:3}},links:{next:"next"}});
  for(const rows of [[old,current],[{...current,attributes:{...current.attributes,unit_price:1499}},old],
     [current,{...old,attributes:{...old.attributes,created_at:current.attributes.created_at}}]]){
    api.mockResolvedValueOnce(history(rows));
    await expect(checkout({...c,sandbox:false,price:null},"buyer@example.org")).rejects.toThrow();
  }
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({data:true});
  api.mockResolvedValueOnce(history([current,old])).mockResolvedValueOnce(Response.json({data:{
    type:"checkouts",attributes:{test_mode:false,store_id:1,variant_id:2,preview:{currency:"USD",subtotal:499},url:"https://store.lemonsqueezy.com/checkout/mock"}
  }}));
  expect(await checkout({...c,sandbox:false},"buyer@example.org")).toMatch(/checkout/);
  expect(rpc).toHaveBeenCalledOnce();
});
it.each([
  {category:"one_time"}, {unit_price:1000}, {renewal_interval_unit:"year"},
  {renewal_interval_quantity:2}, {trial_interval_unit:"day"}, {setup_fee_enabled:true},
  {setup_fee:499}, {usage_aggregation:"sum"}, {scheme:"tiered"}, {variant_id:12},
])("refuses changed billing terms before reserving checkout %j",async patch=>{
  const price={type:"prices",id:"3",attributes:{variant_id:2,unit_price:999,category:"subscription",
    scheme:"standard",renewal_interval_unit:"month",renewal_interval_quantity:1,...patch}};
  const api=vi.fn().mockResolvedValueOnce(Response.json({data:[price]}));
  vi.stubGlobal("fetch",api);
  await expect(checkout({...c,sandbox:false,price:null},"buyer@example.org")).rejects.toThrow("advertised price");
  expect(api).toHaveBeenCalledOnce();
  expect(rpc).not.toHaveBeenCalled();
});

it("checks the real monthly terms, targets just Plus and returns to the private account",async()=>{
  const api=vi.fn();
  vi.stubGlobal("fetch",api);
  const price={type:"prices",id:"3",attributes:{variant_id:2,unit_price:999,category:"subscription",scheme:"standard",renewal_interval_unit:"month",renewal_interval_quantity:1}};
  api.mockResolvedValueOnce(Response.json({data:[price,price]}));
  await expect(checkout({...c,sandbox:false,price:null},"buyer@example.org")).rejects.toThrow();
  expect(rpc).not.toHaveBeenCalled();
  api.mockResolvedValueOnce(Response.json({data:[price]}))
    .mockResolvedValueOnce(Response.json({data:{type:"checkouts",attributes:{test_mode:false,store_id:1,variant_id:2,preview:{currency:"USD",subtotal:499},url:"https://store.lemonsqueezy.com/checkout/mock"}}}));
  rpc.mockResolvedValueOnce({data:true});
  expect(await checkout({...c,sandbox:false,price:null},"buyer@example.org")).toMatch(/checkout/);
  expect(api.mock.calls[1][0]).toContain("filter[variant_id]=2");
  const a=JSON.parse(api.mock.calls[2][1].body).data.attributes;
  expect(a.custom_price).toBe(499);
  expect(a.product_options.enabled_variants).toEqual([2]);
  expect(a.product_options.redirect_url).toBe("https://www.findyourplace.app/dashboard?return=1");
  expect(a.product_options.receipt_link_url).toBe(a.product_options.redirect_url);
  expect(a.checkout_data.email).toBe("buyer@example.org");
});
it.each([
  ["active","2027-04-01T00:00:00Z",null],
  ["past_due",future,null],
  ["unpaid",null,null],
  ["cancelled",null,future],
  ["expired",null,future],
] as const)("processes a signed %s update through the shared store listener even with sales paused",async(status,renewal,ending)=>{
  const {POST}=await import("@/app/api/lemonsqueezy/webhook/route");
  const {NextRequest}=await import("next/server");
  vi.stubEnv("LEMONSQUEEZY_STORE_ID",c.store);
  vi.stubEnv("LEMONSQUEEZY_WEBHOOK_SECRET",c.secret);
  vi.stubEnv("LEMONSQUEEZY_API_KEY",c.key);
  vi.stubEnv("FYP_MEMBER_VARIANT",c.variant);
  vi.stubEnv("FYP_MEMBER_MODE","live");
  vi.stubEnv("VERCEL_ENV","production");
  vi.stubEnv("FYP_MEMBER_SALES","disabled");
  const raw=event({test_mode:false,status,renews_at:renewal,ends_at:ending});
  const post=()=>POST(new NextRequest("https://www.findyourplace.app/api/lemonsqueezy/webhook",{method:"POST",headers:{"x-signature":sign(raw)},body:raw}));
  rpc.mockResolvedValue({data:true});
  expect((await post()).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("member_sync",expect.objectContaining({testing:false,sub_id:"9",state:status,renewal,ending}));
  vi.stubEnv("FYP_MEMBER_MODE","test");
  expect((await post()).status).toBe(503);
  expect(rpc).toHaveBeenCalledOnce();
});
