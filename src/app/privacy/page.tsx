import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Find Your Place handles your data.",
  alternates: { canonical: "/privacy" },
};

/**
 * Plain-language privacy policy. Drafted to match how the product ACTUALLY works
 * (see CLAUDE.md guardrails: AI-profile text is processed server-side, never logged,
 * raw text never persisted). Founder should review before/at launch.
 */
export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-24">
      <header className="flex h-14 items-center">
        <Link href="/">
          <Logo />
        </Link>
      </header>

      <h1 className="mt-8 text-3xl font-light tracking-[-0.02em] sm:text-4xl">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Updated December 15, 2026 · findyourplace.app</p>

      <div className="mt-8 flex flex-col gap-6 text-sm leading-relaxed text-muted-foreground [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground">
        <section>
          <h2>What we collect</h2>
          <p className="mt-2">
            <span className="font-medium text-foreground">Quiz answers.</span> Your responses (climate,
            budget, lifestyle preferences, optional income bands and tax preferences) are used to compute your match and are stored
            with your results so your link keeps working.
          </p>
          <p className="mt-2">
            <span className="font-medium text-foreground">Pasted profile text (optional).</span> If you
            choose the AI-profile or in-your-own-words path, the text you paste is processed on our
            servers only to extract the preferences that drive your match. We do not log its contents
            and we do not store the raw text — only the structured preferences it produced.
          </p>
          <p className="mt-2">
            <span className="font-medium text-foreground">Email address.</span> Collected before checkout
            for your purchase receipt, results recovery, and purchase support.
            We do not add you to promotional email campaigns through checkout.
          </p>
          <p className="mt-2">
            <span className="font-medium text-foreground">Payments.</span> Handled entirely by our payment
            processors (Lemon Squeezy / Stripe). We never see or store your card details.
          </p>
          <p className="mt-2">
            <span className="font-medium text-foreground">Usage analytics.</span> We may measure funnel
            events (e.g. quiz started, results viewed) to improve the product, including via the Meta
            Pixel and Conversions API when enabled.
          </p>
        </section>

        <section>
          <h2>What we never do</h2>
          <p className="mt-2">
            We never scrape your social accounts, never analyze photos or faces, and never sell your
            personal information. All signal comes from what you deliberately give us.
          </p>
        </section>

        <section>
          <h2>Planner and feedback</h2>
          <p className="mt-2">
            Saving a shortlist stores place IDs, the budget, season and priority in this browser.
            Clear it on the planner page. We count planner actions and membership feedback using a
            browser identifier and campaign labels. These events exclude your planner choices.
          </p>
        </section>
        <section>
          <h2>Accounts and support</h2>
          <p>Signing in uses a single-use email code and a session cookie that lasts up to 30 days. Sign out to end that session. We use your signed-in email to check for an existing subscription with Lemon Squeezy before Plus checkout and when you refresh or restore membership. When you open results with Plus, we link the saved report to your account so you can reopen it on other devices. We store membership status, billing references and dates, and any shortlist, preferences and cost baseline you save to your account. You can delete the account shortlist in Account. Device saves are separate and stay in your browser until cleared.</p>
          <p>When you contact support, we forward your reply address and message to our support inbox. We use request limits to reduce unwanted messages.</p>
        </section>
        <section>
          <h2>Where data lives</h2>
          <p className="mt-2">
            Results and emails are stored with our infrastructure providers (Vercel, Supabase).
            Transactional email may be delivered via Resend. Each processes data on our behalf under
            their own security terms.
          </p>
        </section>

        <section>
          <h2>Your choices</h2>
          <p className="mt-2">
            Want your data deleted? Contact us and we&apos;ll remove your runs and email address. Results
            links are private to whoever holds the URL — share them intentionally.
          </p>
        </section>

        <section>
          <h2>Contact</h2>
          <p className="mt-2">
            Questions or requests:{" "}
            <Link className="text-foreground underline underline-offset-4" href="/support">Email support</Link>
            . We may update this policy as the product evolves; the effective date above always reflects
            the current version.
          </p>
        </section>
      </div>

      <p className="mt-10 text-sm text-muted-foreground">
        <Link className="underline underline-offset-4 hover:text-foreground" href="/terms">
          Terms of Service
        </Link>
        {" · "}
        <Link className="underline underline-offset-4 hover:text-foreground" href="/">
          findyourplace.app
        </Link>
      </p>
    </main>
  );
}
