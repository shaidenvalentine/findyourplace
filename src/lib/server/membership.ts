import "server-only";
import { reportProof, saveMemberReport, validReportProof } from "./memberReports";
import { PLUS_CENTS } from "@/lib/pricing";
import { reportId } from "@/lib/reportReturn";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkoutEmail } from "./deliverResults";
import { z } from "zod";

export type Subscription = {subscription_id:string; status:string; renews_at:string|null; ends_at:string|null};
export function accessible(s:Subscription, now=Date.now()){
  const until = s.status==="cancelled" ? s.ends_at : s.status==="active" ? s.renews_at : null;
  return !!until && Date.parse(until)>now;
}

export function config(){
  const mode=process.env.FYP_MEMBER_MODE;
  if(mode!=="test" && mode!=="live")return null;
  const sandbox=mode==="test";
  // A copied environment must never connect a preview to live billing or vice versa.
  const target=process.env.VERCEL_ENV;
  if(target && (target==="production")===sandbox)return null;
  const variant=process.env.FYP_MEMBER_VARIANT;
  const store=process.env.LEMONSQUEEZY_STORE_ID;
  const price=process.env.FYP_MEMBER_PRICE || null;
  // Live deployments can reuse the existing signed order endpoint. Never
  // send test requests using the store's live key or accept a live signature in test.
  const key=process.env.FYP_MEMBER_API_KEY || (!sandbox && process.env.LEMONSQUEEZY_API_KEY);
  const secret=process.env.FYP_MEMBER_WEBHOOK_SECRET || (!sandbox && process.env.LEMONSQUEEZY_WEBHOOK_SECRET);
  if(!key || !secret || !store || !variant || variant===process.env.LEMONSQUEEZY_VARIANT_ID ||
    ![store,variant,...(price?[price]:[])].every(s=>/^[1-9]\d*$/.test(s))) return null;
  return {sandbox,variant,store,price,key,secret};
}
export type Config=NonNullable<ReturnType<typeof config>>;
export function accountReturn(sandbox:boolean) {
  if(!sandbox)return "https://www.findyourplace.app/dashboard?return=1";
  const target=process.env.FYP_MEMBER_TEST_ORIGIN || (process.env.NODE_ENV==="development"?"http://127.0.0.1:4379":"");
  try{
    const url=new URL(target);
    if(url.username || url.password || ["www.findyourplace.app","findyourplace.app"].includes(url.hostname.replace(/\.$/,"")))return null;
    if(url.protocol!=="https:" && !(url.protocol==="http:" && ["127.0.0.1","localhost"].includes(url.hostname)))return null;
    return url.origin+"/dashboard?return=1";
  }catch{return null;}
}
export function offerOpen(){
  const c=config();
  return !!c && !!accountReturn(c.sandbox) && !!getSupabaseAdmin() && !!checkoutEmail(process.env.FYP_SUPPORT_TO) && !!process.env.RESEND_API_KEY?.trim() &&
    !!process.env.SESSION_SECRET && process.env.FYP_MEMBER_SALES==="enabled";
}

export async function subscriptions(email:string,c:Config){
  const db=getSupabaseAdmin();
  if(!db) throw new Error("Unavailable");
  const result=await db.from("member_billing").select("subscription_id,status,renews_at,ends_at")
    .eq("email",email).eq("sandbox",c.sandbox).order("changed_at",{ascending:false});
  if(result.error || !result.data)throw new Error("Billing unavailable");
  return result.data as Subscription[];
}

async function lemonPage(c:Config,path:string,body?:object) {
  const r=await fetch("https://api.lemonsqueezy.com/v1/"+path,{
    headers:{Authorization:"Bearer "+c.key,Accept:"application/vnd.api+json","Content-Type":"application/vnd.api+json"},
    method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw new Error("Lemon unavailable");
  return r.json();
}
async function lemon(c:Config,path:string,body?:object) {
  return (await lemonPage(c,path,body)).data;
}
function hosted(raw:unknown){
  if(typeof raw!=="string")throw new Error("No link");
  const url=new URL(raw);
  if(url.protocol!=="https:" || !url.hostname.endsWith(".lemonsqueezy.com") || url.username || url.password || url.port) throw new Error("Unexpected billing host");
  return url.href;
}
export async function checkout(c:Config,email:string,runId?:string) {
  // Lemon keeps prior prices and orders by creation time, newest first.
  // Never search older prices for a match if the current terms changed.
  const prices=await lemon(c,"prices?filter[variant_id]="+c.variant+"&page[size]=2");
  if(!Array.isArray(prices) || !prices.length)throw new Error("Missing current price");
  const [price,previous]=prices;
  if(prices.length>1 && (previous?.type!=="prices" || String(previous.attributes?.variant_id)!==c.variant ||
      previous.id===price.id || !(Date.parse(price.attributes?.created_at)>Date.parse(previous.attributes?.created_at))))
    throw new Error("Ambiguous price history");
  const p=price.attributes;
  if (price.type!=="prices" || (c.price && price.id!==c.price) || String(p.variant_id)!==c.variant || p.category!=="subscription" ||
    p.scheme!=="standard" || ![999, PLUS_CENTS].includes(p.unit_price) || p.renewal_interval_unit!=="month" ||
    p.renewal_interval_quantity!==1 || p.trial_interval_unit || p.setup_fee_enabled || p.setup_fee || p.usage_aggregation)
    throw new Error("Plan does not match the advertised price");
  const db=getSupabaseAdmin();
  if(!db)throw new Error("No storage");
  let url=accountReturn(c.sandbox);
  if(!url)throw new Error("Test return URL missing");
  if(reportId(runId))url+="&report="+runId;
  const lock=await db.rpc("member_reserve",{address:email,testing:c.sandbox});
  if(lock.error)throw new Error("Unavailable");
  if(!lock.data)return null;

  const result=await lemon(c,"checkouts",{data:{type:"checkouts",attributes:{
    custom_price:PLUS_CENTS,test_mode:c.sandbox,preview:true,expires_at:new Date(Date.now()+15*60000).toISOString(),
    checkout_data:{email,custom:runId?{plus_report:runId,proof:reportProof(runId,c.sandbox,email)}:undefined},checkout_options:{discount:false,subscription_preview:true},
    product_options:{name:"Find Your Place Plus",description:"Full rankings, downloads, monthly suggestions and cost tracking during membership. Renews monthly until cancelled.",
      enabled_variants:[Number(c.variant)],redirect_url:url,receipt_link_url:url,receipt_button_text:"Open my account",
      receipt_thank_you_note:"Sign in with your billing email. Manage or cancel under Account → Membership & billing. For help, visit www.findyourplace.app/support."}
  },relationships:{store:{data:{type:"stores",id:c.store}},variant:{data:{type:"variants",id:c.variant}}}}});
  const a=result.attributes;
  if(result.type!=="checkouts" || a.test_mode!==c.sandbox || a.preview?.currency!=="USD" || a.preview.subtotal!==PLUS_CENTS ||
    String(a.store_id)!==c.store || String(a.variant_id)!==c.variant)throw new Error("Unexpected checkout");
  return hosted(a.url);
}

const subscription=z.object({
  type:z.literal("subscriptions"),id:z.string().regex(/^[1-9]\d*$/),
  attributes:z.object({
    store_id:z.number().int(),variant_id:z.number().int(),test_mode:z.boolean(),user_email:z.string(),
    status:z.enum(["on_trial","active","paused","past_due","unpaid","cancelled","expired"]),
    updated_at:z.iso.datetime({offset:true}),renews_at:z.iso.datetime({offset:true}).nullable(),
    ends_at:z.iso.datetime({offset:true}).nullable(),urls:z.object({customer_portal:z.string()}).optional(),
  })
});
export async function portal(c:Config,email:string,id:string){
  if(!/^\d+$/.test(id))throw new Error("Invalid membership");
  const sub=subscription.parse(await lemon(c,"subscriptions/"+id));
  const a=sub.attributes;
  if(sub.id!==id || checkoutEmail(a.user_email)!==email || a.test_mode!==c.sandbox ||
    String(a.store_id)!==c.store || String(a.variant_id)!==c.variant) throw new Error("Billing mismatch");
  return hosted(a.urls?.customer_portal);
}

export async function receiveSubscription(raw:string,sig:string|null,c:Config){
  if(!sig || !/^[a-f0-9]{64}$/.test(sig) || !timingSafeEqual(Buffer.from(sig,"hex"),
    createHmac("sha256",c.secret).update(raw).digest()))return 401;
  let event;
  try {event=JSON.parse(raw);}catch{return 400;}
  if(!["subscription_created","subscription_updated","subscription_cancelled","subscription_resumed",
    "subscription_expired","subscription_paused","subscription_unpaused"].includes(event?.meta?.event_name))return 200;
  const parsed=subscription.safeParse(event.data);
  if(!parsed.success)return 422;
  const {attributes:a}=parsed.data;
  if(a.test_mode!==c.sandbox || String(a.store_id)!==c.store || String(a.variant_id)!==c.variant)return 200;
  const email=checkoutEmail(a.user_email);
  if(!email)return 422;
  if(!await syncSubscription(parsed.data,email))return 503;
  const custom=event.meta?.custom_data;
  const id=reportId(custom?.plus_report);
  if(event.meta.event_name==="subscription_created" && id && validReportProof(custom.proof,id,c.sandbox,email)){
    try {
      const latest=await subscriptions(email,c);
      if(latest.some(s=>s.subscription_id===parsed.data.id && accessible(s))){
        if(!await saveMemberReport(id,c.sandbox,email))return 409;
      }
    } catch { return 503; }
  }
  return 200;
}

async function syncSubscription(sub:z.infer<typeof subscription>,email:string){
  const {id,attributes:a}=sub;
  const result=await getSupabaseAdmin()?.rpc("member_sync",{
    sub_id:id,testing:a.test_mode,address:email,state:a.status,renewal:a.renews_at,ending:a.ends_at,changed:a.updated_at,
  });
  // False from member_sync means an equal or newer event is already stored.
  return !!result && !result.error && typeof result.data==="boolean";
}

// Called only for the address authenticated by the server session. Treat the
// provider filter as a convenience and verify each record before writing.
export async function reconcileMembership(c:Config,email:string) {
  if(!email || checkoutEmail(email)!==email)throw new Error("Invalid account");
  const page=await lemonPage(c,"subscriptions?filter[store_id]="+c.store+
    "&filter[variant_id]="+c.variant+"&filter[user_email]="+encodeURIComponent(email)+"&page[size]=10");
  const rows=z.array(subscription).max(10).parse(page.data);
  if(page.links?.next || (page.meta?.page?.total ?? rows.length)!==rows.length || rows.length===10 && !page.meta?.page)
    throw new Error("Incomplete subscription list");
  for(const {attributes:a} of rows){
    if(checkoutEmail(a.user_email)!==email || a.test_mode!==c.sandbox ||
      String(a.store_id)!==c.store || String(a.variant_id)!==c.variant)throw new Error("Billing mismatch");
  }
  for(const sub of rows)if(!await syncSubscription(sub,email))throw new Error("Billing unavailable");
  // Always read back after synchronization. Never grant access from a stale response.
  return subscriptions(email,c);
}
