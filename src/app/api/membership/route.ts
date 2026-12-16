import { reportId } from "@/lib/reportReturn";
import { getRun } from "@/lib/server/runStore";
import { reportOwner } from "@/lib/server/memberReports";
import { allow, endSession, localRequest, memberEmail, response } from "@/lib/server/member";
import { accessible, checkout, config, offerOpen, portal, reconcileMembership, subscriptions } from "@/lib/server/membership";
import { LOCATIONS } from "@/data/locations";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { parsePlan } from "@/lib/planner";
import { baseline } from "@/lib/plus";

export async function POST(req:Request) {
  if(!localRequest(req))return response({},403);
  const body=await req.json().catch(()=>null);
  try {
    if(body?.action==="logout"){await endSession();return response({ok:true});}
    const email=await memberEmail();
    const db=getSupabaseAdmin();
    if(!email || !db)return response({},401);
    if(body?.action==="clear") {
      const r=await db.from("member_plans").delete().eq("email",email);
      return response({},r.error?503:200);
    }
    const c=config();
    if(!c)return response({},503);
    const subs=await subscriptions(email,c);
    switch(body?.action){
      case "status":return response({active:subs.some(s=>accessible(s))});
      case "restore":{
        if(!await allow(req,"restore",email))return response({},429);
        const latest=await reconcileMembership(c,email);
        return response({active:latest.some(s=>accessible(s)),found:latest.some(s=>s.status!=="expired") || subs.some(s=>s.status!=="expired")});
      }
      case "billing":{
        if(!subs.some(s=>s.subscription_id===body.id))return response({},403);
        return response({url:await portal(c,email,body.id)});
      }
      case "checkout":{
        if(!offerOpen() || body.confirm!==true)return response({},403);
        if(subs.some(s=>s.status!=="expired"))return response({existing:true},409);
        if(!await allow(req,"checkout",email))return response({},429);
        const id=reportId(body.runId);
        if(body.runId!==undefined){
          if(!id || !(await getRun(id))?.ranking?.length)return response({},422);
          const owner=await reportOwner(id,c.sandbox);
          if(owner && owner!==email)return response({},403);
        }
        // A lost confirmation must not turn into a duplicate payment when the
        // local reservation expires. Never start checkout on a failed lookup.
        const latest=await reconcileMembership(c,email);
        if(latest.some(s=>s.status!=="expired"))return response({existing:true},409);
        const url=await checkout(c,email,id);
        return url?response({url}):response({},409);
      }
      case "save":{
        if(!subs.some(s=>accessible(s)))return response({},403);
        const plan=parsePlan(body.plan,new Set(LOCATIONS.map(p=>p.id)));
        if(!plan)return response({},400);
        const result=await db.from("member_plans").upsert({email,plan,baseline:baseline(plan,LOCATIONS),saved_at:new Date().toISOString()});
        return response({},result.error?503:200);
      }
      default:return response({},400);
    }
  }catch{return response({},503);}
}
