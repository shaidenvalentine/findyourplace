import "server-only";
import { supportHtml } from "./emailSupport";

/** Resend transport. Paid delivery callers must handle a false result. */

const FROM_DEFAULT = "Find Your Place <hello@mail.findyourplace.app>";

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendEmail(opts: { to: string; subject: string; html: string; text?: string; key?: string; report?: string; replyTo?: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json",
        ...(opts.key ? { "Idempotency-Key": opts.key } : {}) },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || FROM_DEFAULT,
        to: opts.to,
        reply_to: opts.replyTo,
        subject: opts.subject,
        html: opts.html,
        text: opts.text,
        attachments: opts.report ? [{
          filename: "Find-Your-Place.txt", content: Buffer.from(opts.report).toString("base64"),
        }] : undefined,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false; // email must never break the funnel
  }
}

/** The "here's your results link" email — sent to verified buyers so the run is never lost. */
export function resultsLinkHtml(resultsUrl: string): string {
  return `
  <div style="background:#10161d;padding:40px 24px;font-family:'Space Grotesk',ui-sans-serif,system-ui,sans-serif;color:#f4f2ec;">
    <div style="max-width:520px;margin:0 auto;">
      <div style="font-size:20px;font-weight:600;margin-bottom:28px;">Find Your Place</div>
      <div style="font-size:28px;font-weight:300;line-height:1.15;letter-spacing:-0.5px;">
        Your results are saved.
      </div>
      <p style="color:#a9b0bc;font-size:15px;line-height:1.6;margin:18px 0 28px;">
        Your top match and full ranking are waiting whenever
        you're ready. This link is yours — it works on any device.
      </p>
      <a href="${resultsUrl}"
         style="display:inline-block;background:#f7f5ef;color:#141a21;text-decoration:none;border-radius:999px;padding:14px 28px;font-size:15px;font-weight:600;">
        Open my results
      </a>
      <p style="color:#6f7683;font-size:12px;margin-top:36px;">
        Keep this private link safe.
      </p>
      ${supportHtml}
    </div>
  </div>`;
}
