import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getSessionSecret } from "@/lib/session/secret";

const secure = process.env.NODE_ENV === "production";
const key = secure ? "__Host-fyp_member" : "fyp_member";
const digest = (token:string) => createHash("sha256").update(token).digest("hex");
export const response = (body:unknown, status=200) => Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});

export function localRequest(req:Request) {
  const origin = req.headers.get("origin");
  const url = new URL(req.url);
  // Next normalizes a loopback URL to localhost even when the browser used 127.0.0.1.
  const same = origin === url.origin || (!secure && url.hostname === "localhost" && origin === "http://127.0.0.1:"+url.port);
  return same && req.headers.get("content-type")?.split(";")[0] === "application/json";
}

export async function allow(req:Request, purpose:string, email:string) {
  const db = getSupabaseAdmin(), secret = getSessionSecret();
  if(!db || !secret) return false;
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  for (const [value, cap] of [[ip,15],[email,4]] as const) {
    const k = createHmac("sha256",secret).update(JSON.stringify([purpose,value])).digest("hex");
    const r = await db.rpc("member_allow",{k,cap,seconds:900});
    if (r.error) throw new Error("Service unavailable");
    if (!r.data) return false;
  }
  return true;
}

export async function startSession(email:string) {
  const db = getSupabaseAdmin();
  if(!db) return false;
  const token = randomBytes(32).toString("hex");
  const maxAge = 30*86400;
  const {error} = await db.from("member_sessions").insert({
    digest:digest(token),email,expires_at:new Date(Date.now()+maxAge*1000).toISOString(),
  });
  if(error) return false;
  const jar = await cookies();
  const previous = jar.get(key)?.value;
  if(previous) await db.from("member_sessions").delete().eq("digest",digest(previous));
  jar.set(key,token,{httpOnly:true,sameSite:"lax",path:"/",secure,maxAge});
  return true;
}
export async function memberEmail() {
  const token = (await cookies()).get(key)?.value;
  if(!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const result = await getSupabaseAdmin()?.from("member_sessions").select("email")
    .eq("digest",digest(token)).gt("expires_at",new Date().toISOString()).maybeSingle();
  return (result?.data?.email as string | undefined) ?? null;
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(key)?.value;
  if(token) {
    const result = await getSupabaseAdmin()?.from("member_sessions").delete().eq("digest",digest(token));
    if(!result || result.error) throw new Error("Sign out unavailable");
  }
  jar.delete(key);
}
