import { afterEach, describe, expect, it, vi } from "vitest";
import { accountPath } from "@/lib/reportReturn";
import { PLUS_CENTS, PLUS_LABEL, PRICE_CENTS, PRICE_LABEL } from "@/lib/pricing";
import { createLemonCheckout } from "./lemonsqueezy";
import { reportProof, validReportProof } from "./memberReports";
import { checkout } from "./membership";
vi.mock("server-only",()=>({}));
vi.mock("@/lib/supabase/server",()=>({ getSupabaseAdmin:()=>({ rpc:async()=>({data:true}) }) }));
const id="62d65a2b-52d3-4632-840e-5849e792c48a";
const email="member@example.test";
afterEach(()=>{ vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("shows the same USD amounts as checkout",()=>{
  expect([PRICE_CENTS,PRICE_LABEL,PLUS_CENTS,PLUS_LABEL]).toEqual([1499,"$14.99",499,"$4.99"]);
});
it("returns only to an internal report through sign-in",()=>{
  expect(accountPath(true,id,true)).toBe("/login?return=1&report="+id);
  expect(accountPath(false,"//example.org")).toBe("/dashboard");
});
it("binds webhook report recovery to the quiz, account and billing environment",()=>{
  vi.stubEnv("SESSION_SECRET","fixture");
  const proof=reportProof(id,false,email);
  expect(validReportProof(proof,id,false,email)).toBe(true);
  expect(validReportProof(proof,id,true,email)).toBe(false);
  expect(validReportProof(proof,id,false,"another@example.test")).toBe(false);
  expect(validReportProof(proof,id+"0",false,email)).toBe(false);
  expect(validReportProof("invalid",id,false,email)).toBe(false);
});
const url="https://fixture.lemonsqueezy.com/checkout";
describe("permanent report checkout",()=>{
  function start(patch:object){
    vi.stubEnv("LEMONSQUEEZY_STORE_ID","10");
    vi.stubEnv("LEMONSQUEEZY_VARIANT_ID","11");
    const api=vi.fn().mockResolvedValue(Response.json({data:{type:"checkouts",attributes:{
      url,store_id:10,variant_id:11,test_mode:false,preview:{currency:"USD",subtotal:1499},...patch
    }}}));
    vi.stubGlobal("fetch",api);
    return {api,request:createLemonCheckout({runId:id,email,redirectUrl:"https://www.findyourplace.app/results/"+id})};
  }
  it("sets the one-time price on the server and retains the receipt",async()=>{
    const {api,request}=start({});
    await expect(request).resolves.toBe(url);
    const attrs=JSON.parse(api.mock.calls[0][1].body).data.attributes;
    expect(attrs).toMatchObject({custom_price:1499,preview:true,checkout_data:{custom:{run_id:id}}});
    expect(attrs.product_options.receipt_link_url).toContain(id);
  });
  it.each([{preview:{currency:"USD",subtotal:2900}},{preview:null},{preview:{currency:"EUR",subtotal:1499}},
    {test_mode:true},{variant_id:12},{store_id:12},{url:"https://example.org"}])("refuses unexpected checkout %j",async patch=>{
    await expect(start(patch).request).rejects.toThrow();
  });
});
it.each([499,999])("checks the recurring override on the monthly catalog variant %i",async unit_price=>{
  const c={store:"1",variant:"2",price:"3",key:"fixture",secret:"fixture",sandbox:false};
  const api=vi.fn().mockResolvedValueOnce(Response.json({data:[{id:"3",type:"prices",attributes:{
    variant_id:2,unit_price,category:"subscription",scheme:"standard",renewal_interval_unit:"month",renewal_interval_quantity:1
  }}]})).mockResolvedValueOnce(Response.json({data:{type:"checkouts",attributes:{
    test_mode:false,store_id:1,variant_id:2,preview:{currency:"USD",subtotal:999},url
  }}}));
  vi.stubGlobal("fetch",api);
  await expect(checkout(c,email,id)).rejects.toThrow("Unexpected checkout");
  const a=JSON.parse(api.mock.calls[1][1].body).data.attributes;
  expect(a.custom_price).toBe(499);
  expect(a.checkout_data.custom.plus_report).toBe(id);
  expect(a.product_options.redirect_url).toBe("https://www.findyourplace.app/dashboard?return=1&report="+id);
});
