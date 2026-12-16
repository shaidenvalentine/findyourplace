import { PRICE_LABEL, PLUS_LABEL } from "@/lib/pricing";
import { WorldHero } from "@/components/marketing/WorldHero";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { LiveCounter } from "@/components/marketing/LiveCounter";
import { PlacePhoto } from "@/components/places/PlacePhoto";
import { Button } from "@/components/ui/button";
import { getLocationById, LOCATION_COUNT } from "@/data/locations";
import { ArrowRight, Camera, Home, Route, Globe2, Fingerprint, Landmark, Timer } from "lucide-react";

/**
 * Real places shown on the landing page — recognizable, photogenic spread across
 * continents. Photos come from the dataset (Wikimedia), same pipeline as /places.
 */
const SHOWCASE_IDS = [
  "lisbon-portugal",
  "bali-indonesia",
  "kyoto-japan",
  "cape-town-south-africa",
  "lake-bled-slovenia",
  "sydney-australia",
];

export default function LandingPage() {
  return (
    <main className="flex flex-col">
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/70 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-2 sm:px-4 max-[370px]:[&_a]:text-xs">
          <Logo className="max-[430px]:[&>span:last-child]:hidden" />
          <Link className="ml-auto mr-3 text-sm hover:underline" href="/planner">Planner</Link>
          <Link className="mr-3 text-sm underline-offset-4 hover:underline" href="/dashboard">Account</Link>
          <Button asChild variant="gradient" size="sm">
            <Link href="/start">Find my place</Link>
          </Button>
        </div>
      </header>

      <WorldHero places={["bali-indonesia", "lake-bled-slovenia", "cape-town-south-africa", "lisbon-portugal", "kyoto-japan"].flatMap(id => {
        const place = getLocationById(id);
        return place ? [{ id, name: place.name, country: place.country }] : [];
      })}>
          <div className="animate-fade-up text-white">
            <h1 className="text-balance text-[3.5rem] font-light leading-[0.98] tracking-[-0.045em] sm:text-7xl lg:text-[5.25rem]">
              Where would you feel <span className="italic text-teal-100">at home?</span>
            </h1>
            <p className="mt-6 max-w-md text-pretty text-lg leading-relaxed text-white/90">
              Tell us what matters in your everyday life. See how {LOCATION_COUNT} places around the world fit your priorities.
            </p>
            <div className="mt-9 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <Button asChild size="lg" variant="gradient" className="w-full sm:w-auto">
                <Link href="/start">
                  Find my place <ArrowRight className="size-4" />
                </Link>
              </Button>
              <p className="text-sm text-white/90">
                Free preview · {PRICE_LABEL} once or {PLUS_LABEL}/month with Plus
                <LiveCounter />
              </p>
            </div>
          </div>

      </WorldHero>

      <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-2 md:py-24">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-teal-200">Free planner</p>
          <h2 className="mt-4 text-balance text-4xl font-light tracking-tight sm:text-5xl">What would a month there look like?</h2>
          <p className="mt-4 max-w-md leading-relaxed text-muted-foreground">Choose three places, set your budget and compare everyday life across seasons. Save your shortlist on this device.</p>
          <Button asChild variant="outline" className="mt-6"><Link href="/planner">Compare three places <ArrowRight /></Link></Button>
        </div>
        <Link href="/planner" className="grid grid-cols-3 gap-2" aria-label="Open the free planner with three examples">
          {["lisbon-portugal","bali-indonesia","cape-town-south-africa"].map((id, i) => {
            const place = getLocationById(id);
            if (!place) return null;
            return <div key={id} className={i === 1 ? "relative -translate-y-3" : "relative"}>
              <PlacePhoto location={place} decorative w={300} scrim className="aspect-[3/5]" rounded="rounded-2xl" />
              <p className="absolute inset-x-0 bottom-3 text-center text-sm text-white">{place.name}</p>
            </div>;
          })}
        </Link>
      </section>

      {/* Stats band — what YOU get, not trivia. Every number points into the quiz. */}
      <section className="border-y border-border bg-surface/40">
        <div className="mx-auto w-full max-w-5xl px-4 py-12">
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            <Stat icon={<Globe2 className="size-5" />} value="250" label="places scored against you" />
            <Stat icon={<Fingerprint className="size-5" />} value="10" label="dimensions of your life weighed" />
            <Stat icon={<Landmark className="size-5" />} value={PRICE_LABEL} label="full results, one time" />
            <Stat icon={<Timer className="size-5" />} value="60s" label="to your first score — free" />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto w-full max-w-5xl px-4 py-20">
        <h2 className="text-center text-3xl font-light tracking-[-0.03em] sm:text-5xl">
          One minute to your match.
        </h2>
        <div className="mt-14 grid gap-4 sm:grid-cols-3">
          <Step n={1} title="Tell us who you are." body="A few quick answers — or paste a profile your own AI wrote about you." />
          <Step n={2} title="See your fit." body="See your top score for free. If your city is on our list, compare its score too." />
          <Step n={3} title="Unlock your place." body="See your full ranking, with reasons and trade-offs to guide your research." />
        </div>
      </section>

      {/* Real places — the dataset is real, photogenic, and one of these could be theirs. */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-20">
        <h2 className="text-balance text-center text-3xl font-light tracking-[-0.03em] sm:text-5xl">
          Explore places you could call home.
        </h2>
        <p className="mx-auto mt-4 max-w-md text-center text-base leading-relaxed text-muted-foreground">
          Surf towns, alpine escapes, and megacities — {LOCATION_COUNT} real places, each
          compared with the preferences you share.
        </p>
        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {SHOWCASE_IDS.map((id) => {
            const l = getLocationById(id);
            if (!l) return null;
            return (
              <Link
                key={id}
                href={`/places/${id}`}
                className="group relative block overflow-hidden rounded-2xl border border-border"
              >
                <PlacePhoto
                  location={l}
                  w={320}
                  scrim
                  rounded="rounded-2xl"
                  className="aspect-[3/4] transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5">
                  <div className="text-sm font-medium text-white">{l.name}</div>
                  <div className="text-[11px] text-white/65">{l.country}</div>
                </div>
              </Link>
            );
          })}
        </div>
        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" variant="gradient">
            <Link href="/start">
              Score me against all {LOCATION_COUNT} <ArrowRight className="size-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="ghost">
            <Link href="/places">
              Browse every place <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Founder story — the reel hook, in the product */}
      <section className="border-y border-border bg-surface/40">
        <div className="mx-auto w-full max-w-3xl px-4 py-20">
          <p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Why this exists
          </p>
          <blockquote className="mt-6 text-balance text-center text-2xl font-light leading-snug tracking-[-0.02em] sm:text-3xl">
            I’ve travelled to 83 countries looking for my place. I built Find Your Place to make it easier for you to find yours.
          </blockquote>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            — Shaiden Valentine, <a href="https://instagram.com/findyourplace.ai" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">@findyourplace.ai</a>
          </p>
          <div className="mt-8 flex justify-center">
            <Button asChild size="lg" variant="gradient">
              <Link href="/start">
                Find my place <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Rooted or nomadic */}
      <section className="mx-auto w-full max-w-5xl px-4 py-20">
        <h2 className="text-center text-3xl font-light tracking-[-0.03em] sm:text-5xl">
          One home, or the whole world?
        </h2>
        <div className="mt-14 grid gap-4 sm:grid-cols-2">
          <ModeCard
            icon={<Home className="size-5" />}
            iconClass="bg-secondary/15 text-secondary"
            title="Rooted"
            body="Compare potential home bases from our list of 250 places using your stated preferences."
          />
          <ModeCard
            icon={<Route className="size-5" />}
            iconClass="bg-primary/15 text-primary"
            title="Nomadic"
            body="Explore a suggested seasonal circuit across multiple places based on your climate preferences."
          />
        </div>
      </section>

      {/* Final CTA */}
      <section className="world-closing relative">
        <div className="mx-auto w-full max-w-5xl px-4 py-24 text-center">
          <h2 className="text-balance text-4xl font-light leading-[1.0] tracking-[-0.03em] sm:text-6xl">
            Your place is out there.
            <br />
            <span className="text-gradient">Let&apos;s find which one.</span>
          </h2>
          <Button asChild size="lg" variant="gradient" className="mt-10">
            <Link href="/start">
              Find my place <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row">
          <Logo />
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/dashboard">My results &amp; billing</Link>
            <Link href="/support">Email support</Link>
            <a href="/scenes/credits.txt" className="hover:text-foreground">Photo credits</a>
            <a
              href="https://instagram.com/findyourplace.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
            >
              <Camera className="size-4" /> @findyourplace.ai
            </a>
            <span className="hidden sm:inline">·</span>
            <Link href="/privacy" className="transition-colors hover:text-foreground">
              Privacy
            </Link>
            <Link href="/terms" className="transition-colors hover:text-foreground">
              Terms
            </Link>
            <span className="hidden sm:inline">·</span>
            <p>© {new Date().getFullYear()} findyourplace.app</p>
          </div>
        </div>
      </footer>
    </main>
  );
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="mb-3 grid size-10 place-items-center rounded-lg bg-primary/15 text-primary">{icon}</div>
      <div className="text-3xl font-normal tracking-tight sm:text-4xl">{value}</div>
      <p className="mt-1 text-sm font-medium text-muted-foreground">{label}</p>
    </div>
  );
}

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <div className="rounded-2xl glass p-8">
      <div className="mb-5 grid size-10 place-items-center rounded-full bg-[linear-gradient(135deg,hsl(var(--primary)),hsl(var(--accent)))] text-base font-bold text-primary-foreground">
        {n}
      </div>
      <h3 className="text-xl font-bold tracking-tight">{title}</h3>
      <p className="mt-2 text-base leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

function ModeCard({
  icon,
  iconClass,
  title,
  body,
}: {
  icon: React.ReactNode;
  iconClass: string;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-2xl glass p-8">
      <div className={`mb-5 grid size-12 place-items-center rounded-xl ${iconClass}`}>{icon}</div>
      <h3 className="text-2xl font-bold tracking-tight">{title}</h3>
      <p className="mt-2 text-base leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}
