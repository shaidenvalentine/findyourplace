import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";

/**
 * Email gate capture — the nurture asset for the ~90% who don't buy on the spot.
 *
 * 1. Persist to `email_captures` (service role; RLS has no client policies). The run_id
 *    FK is best-effort: if the referenced run row isn't in the DB (local dev without
 *    Supabase writes), we retry without it rather than lose the address.
 * This unverified form never grants access or sends private links.
 *
 * Never blocks or fails the paywall flow beyond basic validation.
 */
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: { email?: string; runId?: string; stage?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const email = (body.email ?? "").trim().toLowerCase();
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!valid) return NextResponse.json({ error: "Invalid email" }, { status: 422 });

  const runId = body.runId ?? null;
  const stage = (body.stage ?? "paywall").slice(0, 40);

  const db = getSupabaseAdmin();
  if (db) {
    const { error } = await db.from("email_captures").insert({ email, run_id: runId, stage });
    if (error) {
      // FK miss (run not persisted) or transient — keep the address, drop the reference.
      const retry = await db.from("email_captures").insert({ email, run_id: null, stage });
      if (retry.error) console.error("[capture-email] persist failed:", retry.error.message);
    }
  }

  return NextResponse.json({ ok: true });
}
