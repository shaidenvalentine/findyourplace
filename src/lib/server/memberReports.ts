import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getSessionSecret } from "@/lib/session/secret";

export async function reportOwner(runId: string, sandbox: boolean) {
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Report storage unavailable");
  const { data, error } = await db.from("member_reports").select("email")
    .eq("run_id", runId).eq("sandbox", sandbox).maybeSingle();
  if (error) throw new Error("Report ownership unavailable");
  return data?.email as string | undefined;
}

// The redirect and webhook may arrive in either order. Never reassign a bookmark.
export async function saveMemberReport(runId: string, sandbox: boolean, email: string) {
  const owner = await reportOwner(runId,sandbox);
  if (owner) return owner === email;
  const db = getSupabaseAdmin();
  if (!db) throw new Error("Report storage unavailable");
  const { error } = await db.from("member_reports").insert({run_id:runId,sandbox,email});
  if (!error) return true;
  if (error.code === "23505") return (await reportOwner(runId,sandbox)) === email;
  throw new Error("Could not save Plus report");
}

// A signed webhook authenticates Lemon, but checkout metadata can be user supplied.
// Only link the original quiz to the same verified address that initiated checkout.
export function reportProof(runId:string, sandbox:boolean, email:string) {
  const secret=getSessionSecret();
  if (!secret) throw new Error("Account service unavailable");
  return createHmac("sha256",secret).update(JSON.stringify(["plus-report",runId,sandbox,email])).digest("hex");
}
export function validReportProof(proof:unknown, runId:string, sandbox:boolean, email:string) {
  return typeof proof==="string" && /^[a-f0-9]{64}$/.test(proof) &&
    timingSafeEqual(Buffer.from(proof,"hex"),Buffer.from(reportProof(runId,sandbox,email),"hex"));
}
