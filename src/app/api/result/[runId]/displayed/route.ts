import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin/session";

// A visible browser render is a support signal, never proof of identity or payment.
export async function POST(req: Request, { params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  if (req.headers.get("sec-fetch-site") === "same-origin" && z.uuid().safeParse(runId).success && !await isAdmin()) {
    await getSupabaseAdmin()?.from("unlocked_results")
      .update({ first_displayed_at: new Date().toISOString() })
      .eq("run_id", runId).is("first_displayed_at", null);
  }
  return new Response(null, { status: 204 });
}
