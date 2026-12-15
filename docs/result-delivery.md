# Result delivery

## Before release

- Apply the result_delivery migration with the normal Supabase release process. Verify the server can read the table and run both code functions while anonymous users cannot.
- Set SESSION_SECRET and RESEND_API_KEY on the server. Verify EMAIL_FROM or the default hello@findyourplace.app before accepting checkouts. Disable link rewriting for private mail. The app blocks production checkout when required configuration is absent.
- Use https://www.findyourplace.app/api/lemonsqueezy/webhook for order_created. The apex hostname redirects. A redirect misses the app handler. Confirm the saved destination in the merchant console and require a successful response and a persisted ranking.
- In a permitted test, check the redirect, the receipt link, the attachment, the download and My results on another device. Confirm an expired code and a consumed code both fail. Exclude free orders from sales.

## Support

- Match the merchant order to the exact saved run using signed custom data. For Lemon Squeezy, the stored reference uses ls_ followed by the API order ID, which differs from the receipt number.
- Check unlocked_results and onboarding_runs without loading a customer page as the buyer. Existing orders need a verified provider reference and buyer email before linking to result_delivery. Never infer ownership from email_captures. Do not re-score.
- A successful unlock precedes automatic email. The sender uses a stable order key and records accepted_at on acceptance. Failed email requests return a retryable error. Inspect pending rows and provider logs before replaying. Acceptance is separate from inbox delivery.
- first_displayed_at records when a browser reports a visible ranking, excluding signed-in administrators. It is a support hint, not proof of buyer identity. A direct reply can confirm access.
- Keep private links and customer addresses out of tickets and analytics. Check for prior messages before sending any support email.
