import { supportHtml, supportText } from "@/lib/server/emailSupport";
import { createHmac, randomInt } from "node:crypto";
import { allow, localRequest, startSession } from "@/lib/server/member";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getSessionSecret } from "@/lib/session/secret";
import { checkoutEmail } from "@/lib/server/deliverResults";
import { isEmailConfigured, sendEmail } from "@/lib/server/email";

const reply = (status: number, results?: unknown) =>
  Response.json({ results }, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(req: Request) {
  if (!localRequest(req)) return reply(403);
  const body = await req.json().catch(() => null);
  const email = checkoutEmail(body?.email);
  const db = getSupabaseAdmin();
  const secret = getSessionSecret();
  if (!email) return reply(400);
  if (!db || !secret || !isEmailConfigured()) return reply(503);
  const hash = (code: string) => createHmac("sha256", secret).update(JSON.stringify(["results", email, code])).digest("hex");
  if (body.code === undefined) {
    try {
      if (!await allow(req,"login",email)) return reply(429);
      const code = String(randomInt(10000000, 100000000));
      const { data, error } = await db.rpc("issue_member_code", { address: email, proof: hash(code) });
      if (error) return reply(503);
      // All addresses are eligible. A suppressed duplicate uses the previous code.
      if (data === false) return reply(202);
      if (data !== true) return reply(503);
      const text = "Your Find Your Place code is " + code + ". It expires in 10 minutes. Never share this code. If you didn’t request it, you can ignore this email.";
      if (!await sendEmail({ to: email, subject: "Your Find Your Place sign-in code",
        text: text + supportText, html: "<p>" + text + "</p>" + supportHtml })) {
        // Remove only our own unsent challenge so an immediate retry works.
        await db.from("result_codes").delete().eq("email",email).eq("digest",hash(code));
        return reply(503);
      }
      return reply(202);
    } catch { return reply(503); }
  }
  if (typeof body.code !== "string" || !/^\d{8}$/.test(body.code)) return reply(400);
  const check = await db.rpc("consume_result_code", { address: email, proof: hash(body.code) });
  if (check.error) return reply(503);
  if (check.data !== true) return reply(403);
  return await startSession(email) ? reply(200) : reply(503);
}
