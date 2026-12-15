import "server-only";
import { supportHtml, supportText } from "./emailSupport";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { ScoredRun } from "@/lib/run";
import { resultReport } from "./resultReport";
import { sendEmail } from "./email";

export function checkoutEmail(value: unknown) {
  return z.string().trim().max(254).pipe(z.email()).safeParse(value).data?.toLowerCase();
}

// Only called from signed provider handlers, after the ranking has been unlocked.
// The first verified order owns the result. Replays cannot change its recipient.
export async function deliverResults(run: ScoredRun, ref: string, buyer: unknown) {
  const email = checkoutEmail(buyer);
  const db = getSupabaseAdmin();
  if (!email || !db || !run.ranking?.length || !z.uuid().safeParse(run.runId).success) return false;
  const { error: write } = await db.from("result_delivery").upsert({
    run_id: run.runId, provider_ref: ref, email,
  }, { onConflict: "run_id", ignoreDuplicates: true });
  if (write) return false;
  const { data, error } = await db.from("result_delivery").select("provider_ref,email,accepted_at")
    .eq("run_id", run.runId).single();
  if (error || data?.provider_ref !== ref || data.email !== email) return false;
  if (data.accepted_at) return true;

  const url = "https://www.findyourplace.app/results/" + run.runId;
  const top = run.ranking[0];
  const summary = `${top.name}, ${top.country} · ${top.totalScore}/100`;
  const safe = summary.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const sent = await sendEmail({
    to: email, key: "results-" + ref, subject: "Your Find Your Place results are ready",
    text: "Your top match is " + summary + ".\nOpen your private ranking at " + url +
      "\nThe full report is attached. You can also return using your checkout email at https://www.findyourplace.app/login." + supportText,
    html: `<div style="font:16px/1.6 system-ui,sans-serif;max-width:520px;margin:auto;padding:24px">
      <p>Find Your Place</p><h1>Your top match</h1><p>${safe}</p>
      <p><a href="${url}">Open my full ranking</a></p>
      <p>Your full report is attached. Keep this link private. To get back in later,
      <a href="https://www.findyourplace.app/login">use your checkout email</a>.</p>${supportHtml}</div>`,
    report: resultReport(run),
  });
  if (!sent) return false;
  const saved = await db.from("result_delivery").update({ accepted_at: new Date().toISOString() })
    .eq("run_id", run.runId).eq("provider_ref", ref);
  return !saved.error;
}
