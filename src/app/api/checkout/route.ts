import { plusAccess } from "@/lib/server/reportAccess";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getRun, putRun, isUnlocked } from "@/lib/server/runStore";
import { buildScoredRun } from "@/lib/buildRun";
import { PRICE_CENTS, CURRENCY, activePaymentProvider } from "@/lib/pricing";
import { createLemonCheckout } from "@/lib/server/lemonsqueezy";
import { hasScoringPreferences } from "@/lib/match/engine";
import { checkoutRequestSchema } from "@/lib/scoringRequestSchema";

/**
 * Starts the one-time unlock checkout. The active rail is chosen by config
 * (see activePaymentProvider — Lemon Squeezy first, then Stripe, then dev):
 * - Lemon Squeezy: creates a hosted LS checkout, returns `{ mode: "lemonsqueezy", url }`.
 * - Stripe: creates a Stripe Checkout Session, returns `{ mode: "stripe", url }`.
 *   Both tag the runId so their webhook can unlock it after a verified payment.
 * - Dev (no rail configured): returns `{ mode: "dev" }` so the UI uses the dev unlock.
 *   The gate is still server-enforced — dev unlock is refused once a rail is live
 *   (see /api/unlock).
 */
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = checkoutRequestSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid checkout inputs" }, { status: 422 });
  const body = parsed.data;
  const runId = body.runId;
  const provider = activePaymentProvider();
  if ((provider !== "dev" && !getSupabaseAdmin()) ||
      (provider === "dev" && process.env.NODE_ENV === "production")) {
    return NextResponse.json({ error: "Checkout is temporarily unavailable. Please try again later." }, { status: 503 });
  }
  // Do not send someone to payment until their result is durably stored.
  try {
    if (await isUnlocked(runId) || await plusAccess(runId)) return NextResponse.json({ mode: "already-unlocked" });
    if (provider !== "dev" && process.env.NODE_ENV === "production") {
      const db = getSupabaseAdmin();
      if (!db || !process.env.RESEND_API_KEY || !process.env.SESSION_SECRET ||
          (await db.from("result_delivery").select("run_id").limit(1)).error) {
        return NextResponse.json({ error: "Result delivery is temporarily unavailable." }, { status: 503 });
      }
    }
    if (!(await getRun(runId))) {
      if (body.inputs) {
        if (!hasScoringPreferences(body.inputs)) {
          return NextResponse.json({ error: "Add a scoring preference before unlocking your matches." }, { status: 422 });
        }
        await putRun(buildScoredRun({ runId, createdAt: Date.now(), inputs: body.inputs, source: "quiz" }));
      } else {
        return NextResponse.json({ error: "Run not found" }, { status: 404 });
      }
    }
  } catch {
    return NextResponse.json({ error: "Unable to save your results. Please try again." }, { status: 503 });
  }

  // Never let a caller's Origin header send the buyer's private results to another site.
  const origin = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;

  if (provider === "dev") {
    return NextResponse.json({ mode: "dev" });
  }

  if (provider === "lemonsqueezy") {
    try {
      const url = await createLemonCheckout({
        runId,
        email: body.email,
        redirectUrl: `${origin}/results/${runId}?unlocked=1`,
      });
      return NextResponse.json({ mode: "lemonsqueezy", url });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Checkout failed";
      return NextResponse.json({ error: msg }, { status: 502 });
    }
  }

  try {
    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      // Lets buyers enter promo codes (e.g. 100%-off creator/friend codes) created in
      // the Stripe dashboard. The webhook accepts the resulting $0 sessions.
      allow_promotion_codes: true,
      customer_email: body.email || undefined,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: CURRENCY,
            unit_amount: PRICE_CENTS,
            product_data: {
              name: "Find Your Place — full results unlock",
              description: "Your #1 match, full ranking and relocation planning tools.",
            },
          },
        },
      ],
      metadata: { runId },
      success_url: `${origin}/results/${runId}?unlocked=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/results/${runId}`,
    });

    return NextResponse.json({ mode: "stripe", url: session.url });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Checkout failed";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
