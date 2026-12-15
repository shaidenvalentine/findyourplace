import { NextRequest, NextResponse } from "next/server";
import { deliverResults } from "@/lib/server/deliverResults";
import { getRun, markUnlocked } from "@/lib/server/runStore";
import { getCreatorStore } from "@/lib/creators/store";
import { verifyLemonSignature } from "@/lib/server/lemonsqueezy";
import { lemonOrderUnlocks } from "@/lib/unlockDecision";
import { PRICE_CENTS, CURRENCY } from "@/lib/pricing";
import { sendCapiEvent } from "@/lib/server/metaCapi";

/**
 * Lemon Squeezy webhook — the SERVER-VERIFIED source of truth for unlocks on the LS rail.
 *
 * On a signature-verified `order_created` that is paid OR $0 (100%-off discount code):
 *   1. Mark the run unlocked (runId arrives in `meta.custom_data.run_id`).
 *   2. If attributed to a creator, record the conversion using the LS order id as the
 *      idempotency key so webhook retries don't double-credit.
 *
 * Set LEMONSQUEEZY_WEBHOOK_SECRET and point an LS webhook (order_created) at
 * /api/lemonsqueezy/webhook.
 */
export const runtime = "nodejs";

type LemonEvent = {
  meta?: { event_name?: string; custom_data?: { run_id?: string } };
  data?: {
    id?: string;
    attributes?: {
      status?: string; total?: number; user_email?: string | null;
      store_id?: number; test_mode?: boolean;
      first_order_item?: { variant_id?: number };
    };
  };
};

export async function POST(req: NextRequest) {
  if (!process.env.LEMONSQUEEZY_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Lemon Squeezy not configured" }, { status: 503 });
  }

  const raw = await req.text();
  if (!verifyLemonSignature(raw, req.headers.get("x-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event: LemonEvent;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // The original listener can receive subscription changes without granting report access.
  if (typeof event.meta?.event_name === "string" && event.meta.event_name.startsWith("subscription_")) {
    const {config,receiveSubscription} = await import("@/lib/server/membership");
    const member=config();
    if (!member || member.sandbox) return NextResponse.json({received:false},{status:503});
    const status=await receiveSubscription(raw,req.headers.get("x-signature"),{
      ...member,secret:process.env.LEMONSQUEEZY_WEBHOOK_SECRET,
    });
    return NextResponse.json({received:status===200},{status});
  }

  // Unlock on paid orders AND $0 orders (100%-off discount codes skip payment
  // processing, so LS may report them as `pending` instead of `paid`) — see
  // lemonOrderUnlocks for the full decision + its tests.
  const attrs = event.data?.attributes;
  if (event.meta?.event_name === "order_created" && attrs && lemonOrderUnlocks(attrs)) {
    if (attrs.test_mode ||
        String(attrs.store_id) !== process.env.LEMONSQUEEZY_STORE_ID ||
        String(attrs.first_order_item?.variant_id) !== process.env.LEMONSQUEEZY_VARIANT_ID) {
      console.warn("LS order ignored", attrs.test_mode ? "test" :
        String(attrs.store_id) !== process.env.LEMONSQUEEZY_STORE_ID ? "store" : "variant");
      return NextResponse.json({ received: true });
    }
    const runId = event.meta?.custom_data?.run_id;
    if (!runId || !event.data?.id || !Number.isInteger(attrs.total) || attrs.total! < 0) {
      console.error("LS order missing result reference or valid total");
      return NextResponse.json({ error: "Incomplete order" }, { status: 422 });
    }
    const run = await getRun(runId);
    if (!run?.ranking?.length) {
      return NextResponse.json({ error: "Results not available; retry delivery." }, { status: 503 });
    }
    await markUnlocked(runId, {
      providerRef: event.data?.id ? `ls_${event.data.id}` : null,
      amountCents: attrs.total ?? PRICE_CENTS,
    });

    if (!await deliverResults(run, "ls_" + event.data.id, attrs.user_email)) {
      return NextResponse.json({ error: "Retry result email" }, { status: 503 });
    }
    if (attrs.total === 0) return NextResponse.json({ received: true });

    // Server-verified Purchase → Meta CAPI (deduped with the client copy by event_id).
    await sendCapiEvent({
      event: "purchase",
      eventId: `purchase_${runId}`,
      value: (attrs.total ?? PRICE_CENTS) / 100,
      currency: CURRENCY.toUpperCase(),
      email: attrs.user_email ?? null,
    });

    // Record the creator conversion (50% cut by default).
    const orderId = event.data?.id;
    if (run?.creatorId && orderId) {
      const store = getCreatorStore();
      const creator = await store.getCreatorById(run.creatorId);
      if (creator) {
        const amountCents = attrs.total ?? PRICE_CENTS; // LS `total` is in cents
        await store.recordConversion({
          creatorId: creator.id,
          runId,
          stripeSessionId: `ls_${orderId}`, // provider ref → idempotency key
          email: attrs.user_email ?? null,
          amountCents,
          creatorCutCents: Math.round((amountCents * creator.revSharePct) / 100),
          status: "pending",
        });
      }
    }
  }

  return NextResponse.json({ received: true });
}
