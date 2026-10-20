import { NextRequest, NextResponse } from "next/server";
import { getRun, putRun, markUnlocked } from "@/lib/server/runStore";
import { buildScoredRun } from "@/lib/buildRun";
import { isPaymentConfigured } from "@/lib/pricing";
import { checkoutRequestSchema } from "@/lib/scoringRequestSchema";
import { hasScoringPreferences } from "@/lib/match/engine";

/**
 * DEV-ONLY unlock. When NO payment rail is configured (local development), this lets the
 * funnel complete end-to-end without real payment. The moment any rail is live (Stripe
 * OR Lemon Squeezy keys set), this path is refused — the ONLY way to unlock then is the
 * server-verified webhook for that rail. This preserves the "gate holds" guardrail.
 */
export async function POST(req: NextRequest) {
  if (isPaymentConfigured() || process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Dev unlock disabled — unlock only via verified payment." },
      { status: 403 }
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = checkoutRequestSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid unlock inputs" }, { status: 422 });
  const body = parsed.data;
  const runId = body.runId;
  // Cold-lambda fallback: rebuild from inputs so we never error on the first try.
  if (!(await getRun(runId))) {
    if (body.inputs) {
      if (!hasScoringPreferences(body.inputs)) return NextResponse.json({ error: "Add a preference before unlocking test results." }, { status: 422 });
      await putRun(buildScoredRun({ runId, createdAt: Date.now(), inputs: body.inputs, source: "quiz" }));
    } else {
      return NextResponse.json({ error: "Run not found" }, { status: 404 });
    }
  }

  // A simulated unlock is never revenue and must not accrue creator commission.
  await markUnlocked(runId, { amountCents: 0 });

  return NextResponse.json({ unlocked: true, dev: true });
}
