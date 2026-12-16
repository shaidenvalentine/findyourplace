import "server-only";
import { PRICE_CENTS } from "@/lib/pricing";
import crypto from "node:crypto";

/**
 * Lemon Squeezy payment rail (merchant of record — handles global VAT/GST/sales tax).
 *
 * Mirrors the Stripe shape: create a hosted checkout, then unlock from a server-verified
 * webhook. The runId rides along in `checkout_data.custom` and comes back to our webhook
 * as `meta.custom_data.run_id`. Checkout pricing is set server-side and verified before redirect.
 */

const LS_CHECKOUTS_URL = "https://api.lemonsqueezy.com/v1/checkouts";

export async function createLemonCheckout(opts: {
  runId: string;
  email?: string;
  redirectUrl: string;
}): Promise<string> {
  const apiKey = process.env.LEMONSQUEEZY_API_KEY!;
  const storeId = process.env.LEMONSQUEEZY_STORE_ID!;
  const variantId = process.env.LEMONSQUEEZY_VARIANT_ID!;

  const res = await fetch(LS_CHECKOUTS_URL, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: {
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          custom_price: PRICE_CENTS,
          preview: true,
          expires_at: new Date(Date.now() + 30 * 60000).toISOString(),
          checkout_data: {
            email: opts.email || undefined,
            custom: { run_id: opts.runId },
          },
          product_options: {
            name: "Find Your Place — full results",
            description: "Your #1 match, full place ranking, and relocation planning tools. One-time purchase.",
            redirect_url: opts.redirectUrl,
            receipt_button_text: "Open my results",
            receipt_link_url: opts.redirectUrl,
            receipt_thank_you_note: "Your results link is personal. Save this receipt so you can return on any device.",
            enabled_variants: [Number(variantId)],
          },
        },
        relationships: {
          store: { data: { type: "stores", id: String(storeId) } },
          variant: { data: { type: "variants", id: String(variantId) } },
        },
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Lemon Squeezy checkout failed (${res.status})`);
  }

  const { data } = await res.json();
  const a = data?.attributes;
  if (data?.type !== "checkouts" || a?.test_mode !== false || String(a.store_id) !== storeId ||
      String(a.variant_id) !== variantId || a.preview?.currency !== "USD" ||
      a.preview.subtotal !== PRICE_CENTS) throw new Error("Unexpected report checkout");
  const url = new URL(a.url);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".lemonsqueezy.com") ||
      url.username || url.password || url.port) throw new Error("Invalid checkout link");
  return url.href;
}

/**
 * Verify a Lemon Squeezy webhook. LS signs the raw request body with HMAC-SHA256 (hex)
 * using the per-webhook signing secret, sent in the `X-Signature` header.
 */
export function verifyLemonSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const digest = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const expected = Buffer.from(digest);
  const received = Buffer.from(signature);
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(expected, received);
}
