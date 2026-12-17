import "server-only";
import { creativeOverview } from "./creative";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FUNNEL_STEPS, type AnalyticsEventInput, type AnalyticsEventName } from "./events";

/**
 * First-party analytics store — mirrors the CreatorStore dual pattern:
 *   - SupabaseAnalyticsStore (production): persists to analytics_events (migration 0003)
 *     and composes the admin dashboard from analytics_events + onboarding_runs +
 *     unlocked_results + email_captures via the service role.
 *   - InMemoryAnalyticsStore (dev fallback): funnel derived from recorded events only,
 *     so the whole app still runs locally with no DB.
 *
 * The aggregate `overview()` fetches events within the window and reduces in JS.
 * Volume at launch stage is low; if it ever grows, move the reduction into a Postgres
 * RPC. Counts are DISTINCT-session where a funnel-step count is meant (one visitor
 * answering three questions is one session), and raw-row where a total is meant.
 */

export type FunnelRow = { name: AnalyticsEventName; label: string; sessions: number; fromPrevious: number | null };
export type QuizStepRow = { index: number; key: string | null; sessions: number };
export type DayRow = { date: string; quizStarts: number; completions: number; purchases: number };

export type AnalyticsOverview = {
  campaigns: ReturnType<typeof creativeOverview>;
  windowDays: number;
  funnel: FunnelRow[];
  reach: {
    places: number;
    choices: number;
    selected: number;
    report: number;
    plus: number;
    either: number;
  };
  quizSteps: QuizStepRow[];
  byDay: DayRow[];
  runs: { total: number; bySource: { source: string; count: number }[] };
  topPlaces: { name: string; count: number }[];
  revenue: { totalCents: number; unlocks: number; aovCents: number };
  emails: { total: number };
  rates: {
    startToComplete: number; // %
    completeToPaywall: number;
    paywallToPurchase: number;
    overall: number; // quiz_start → purchase
  };
};

export interface AnalyticsStore {
  record(event: AnalyticsEventInput): Promise<void>;
  overview(windowDays: number): Promise<AnalyticsOverview>;
}

function pct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

// ─────────────────────────────────────────────────────────────────────────────
// Supabase — production.
// ─────────────────────────────────────────────────────────────────────────────
type EventRow = {
  name: string;
  source?: string | null;
  run_id?: string | null;
  session_id: string | null;
  step_index: number | null;
  step_key: string | null;
  created_at: string;
};

// PostgREST may cap a single response at 1,000 rows. Use a fixed window
// and a stable order so a successful post cannot silently truncate the funnel.
async function loadEvents(db: SupabaseClient, since: string) {
  const end = new Date().toISOString();
  const rows: EventRow[] = [];
  const size = 500;
  for (;;) {
    const page = await db.from("analytics_events")
      .select("name, run_id, session_id, step_index, step_key, source, created_at", {count:"exact"})
      .gte("created_at",since).lte("created_at",end)
      .order("created_at").order("id").range(rows.length,rows.length + size - 1);
    if (page.error || !page.data) throw new Error("Unable to read analytics");
    rows.push(...page.data);
    if (page.count == null ? page.data.length < size : rows.length >= page.count) return rows;
    if (!page.data.length) throw new Error("Incomplete analytics window");
  }
}

class SupabaseAnalyticsStore implements AnalyticsStore {
  constructor(private db: SupabaseClient) {}

  async record(e: AnalyticsEventInput): Promise<void> {
    const { error } = await this.db.from("analytics_events").insert({
      name: e.name,
      run_id: e.runId ?? null,
      step_key: e.stepKey ?? null,
      step_index: e.stepIndex ?? null,
      source: e.source ?? null,
      session_id: e.sessionId ?? null,
      path: e.path ?? null,
    });
    if (error) console.error("[analytics] record failed:", error.message);
  }

  async overview(windowDays: number): Promise<AnalyticsOverview> {
    const sinceIso = new Date(Date.now() - windowDays * 86_400_000).toISOString();

    const [events, runs, unlocks, emails] = await Promise.all([
      loadEvents(this.db, sinceIso),
      this.db
        .from("onboarding_runs")
        .select("source, ranking_json, created_at")
        .gte("created_at", sinceIso)
        .limit(100_000),
      this.db
        .from("unlocked_results")
        .select("run_id, amount_cents, unlocked_at, first_displayed_at", { count: "exact" })
        .gt("amount_cents", 0)
        .gte("unlocked_at", sinceIso)
        .limit(100_000),
      this.db
        .from("email_captures")
        .select("id", { count: "exact", head: true })
        .gte("created_at", sinceIso),
    ]);

    if (unlocks.error || (unlocks.count != null && unlocks.count !== unlocks.data?.length)) throw new Error("Unable to verify paid unlocks");
    const unlockRows = unlocks.data ?? [];
    const totalCents = unlockRows.reduce((s, r) => s + r.amount_cents, 0);
    const unlockCount = unlockRows.length;

    // Browser purchase beacons can be absent, repeated or generated by a $0
    // receipt. Use the ledger for dates and counts and retain session attribution.
    const raw = events;
    const campaigns = creativeOverview(raw, unlockRows);
    const attempts = new Map<string, EventRow[]>();
    for (const event of raw) {
      if (event.name !== "checkout_start" || !event.run_id) continue;
      const list = attempts.get(event.run_id) ?? [];
      list.push(event);
      attempts.set(event.run_id, list);
    }
    const eventRows: EventRow[] = raw.filter(e => e.name !== "purchase");
    for (const row of unlockRows) {
      const candidates = new Set((attempts.get(row.run_id) ?? [])
        .filter(e => Date.parse(e.created_at) <= Date.parse(row.unlocked_at)).map(e => e.session_id));
      const [session] = candidates;
      eventRows.push({ name: "purchase", session_id: candidates.size === 1 ? session : null,
        step_key: null, step_index: null, created_at: row.unlocked_at });
    }

    // Runs by entry path + top matched places (the #1 of each run's ranking).
    const runRows = (runs.data ?? []) as { source: string | null; ranking_json: unknown }[];
    const bySource = new Map<string, number>();
    const places = new Map<string, number>();
    for (const r of runRows) {
      const src = r.source ?? "quiz";
      bySource.set(src, (bySource.get(src) ?? 0) + 1);
      const top = Array.isArray(r.ranking_json) ? (r.ranking_json[0] as { name?: string } | undefined) : undefined;
      if (top?.name) places.set(top.name, (places.get(top.name) ?? 0) + 1);
    }

    return composeOverview({
      windowDays,
      eventRows,
      campaigns,
      totalCents,
      unlockCount,
      runsTotal: runRows.length,
      bySource: [...bySource.entries()].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count),
      topPlaces: [...places.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 10),
      emailTotal: emails.count ?? 0,
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// In-memory — dev fallback (lost on lambda recycle).
// ─────────────────────────────────────────────────────────────────────────────
class InMemoryAnalyticsStore implements AnalyticsStore {
  private events: (AnalyticsEventInput & { at: number })[] = [];

  async record(e: AnalyticsEventInput): Promise<void> {
    this.events.push({ ...e, at: Date.now() });
  }

  async overview(windowDays: number): Promise<AnalyticsOverview> {
    const since = Date.now() - windowDays * 86_400_000;
    const eventRows: EventRow[] = this.events
      .filter((e) => e.at >= since)
      .map((e) => ({
        name: e.name,
        source: e.source,
        run_id: e.runId,
        session_id: e.sessionId ?? null,
        step_index: e.stepIndex ?? null,
        step_key: e.stepKey ?? null,
        created_at: new Date(e.at).toISOString(),
      }));
    return composeOverview({
      windowDays,
      eventRows: eventRows.filter(e => e.name !== "purchase"),
      campaigns: creativeOverview(eventRows, []),
      totalCents: 0,
      unlockCount: 0,
      runsTotal: eventRows.filter((e) => e.name === "quiz_complete").length,
      bySource: [],
      topPlaces: [],
      emailTotal: 0,
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared reduction — turns raw event rows + DB aggregates into the dashboard shape.
// ─────────────────────────────────────────────────────────────────────────────
function composeOverview(args: {
  campaigns: AnalyticsOverview["campaigns"];
  windowDays: number;
  eventRows: EventRow[];
  totalCents: number;
  unlockCount: number;
  runsTotal: number;
  bySource: { source: string; count: number }[];
  topPlaces: { name: string; count: number }[];
  emailTotal: number;
}): AnalyticsOverview {
  const { eventRows } = args;

  // A ledger order can lack a matching browser. Never invent browsers for page events.
  const sessionsByEvent = new Map<AnalyticsEventName, Set<string>>();
  // Distinct sessions reaching each quiz step index.
  const sessionsByStep = new Map<number, Set<string>>();
  const stepKeys = new Map<number, string>();
  const dayMap = new Map<string, { quizStarts: Set<string>; completions: Set<string>; purchases: number }>();

  let anon = 0;
  for (const row of eventRows) {
    const name = row.name as AnalyticsEventName;
    if (!row.session_id && name !== "purchase") continue;
    const sid = row.session_id || `anon_${anon++}`;

    if (!sessionsByEvent.has(name)) sessionsByEvent.set(name, new Set());
    sessionsByEvent.get(name)!.add(sid);

    if (name === "quiz_step" && row.step_index != null) {
      if (!sessionsByStep.has(row.step_index)) sessionsByStep.set(row.step_index, new Set());
      sessionsByStep.get(row.step_index)!.add(sid);
      if (row.step_key) stepKeys.set(row.step_index, row.step_key);
    }

    const day = dayKey(row.created_at);
    if (!dayMap.has(day)) dayMap.set(day, { quizStarts: new Set(), completions: new Set(), purchases: 0 });
    const bucket = dayMap.get(day)!;
    if (name === "quiz_start") bucket.quizStarts.add(sid);
    else if (name === "quiz_complete") bucket.completions.add(sid);
    else if (name === "purchase") bucket.purchases++;
  }

  // A direct entry or a completion from a prior window is still activity,
  // but it cannot convert a different visitor's start.
  const times = new Map<string, Map<string, {first: number; last: number}>>();
  for (const row of eventRows) {
    if (!row.session_id) continue;
    const t = Date.parse(row.created_at);
    if (!Number.isFinite(t)) continue;
    if (!times.has(row.name)) times.set(row.name, new Map());
    const group = times.get(row.name)!;
    const prev = group.get(row.session_id);
    group.set(row.session_id, {first: Math.min(prev?.first ?? t, t), last: Math.max(prev?.last ?? t, t)});
  }
  function rate(from: AnalyticsEventName, to: AnalyticsEventName) {
    const starts = times.get(from);
    if (!starts?.size) return null;
    let converted = 0;
    for (const [id, {first}] of starts) {
      if ((times.get(to)?.get(id)?.last ?? -Infinity) >= first) converted++;
    }
    return pct(converted, starts.size);
  }

  const funnel: FunnelRow[] = FUNNEL_STEPS.map((s, i) => ({
    fromPrevious: i ? rate(FUNNEL_STEPS[i-1].name, s.name) : null,
    name: s.name,
    label: s.label,
    sessions: sessionsByEvent.get(s.name)?.size ?? 0,
  }));

  const quizSteps: QuizStepRow[] = [...sessionsByStep.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([index, set]) => ({ index, key: stepKeys.get(index) ?? null, sessions: set.size }));

  const byDay: DayRow[] = [...dayMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, b]) => ({
      date,
      quizStarts: b.quizStarts.size,
      completions: b.completions.size,
      purchases: b.purchases,
    }));

  return {
    windowDays: args.windowDays,
    campaigns: args.campaigns,
    funnel,
    reach: {
      places: sessionsByEvent.get("entry_places_view")?.size ?? 0,
      choices: sessionsByEvent.get("entry_paths_view")?.size ?? 0,
      selected: sessionsByEvent.get("entry_path_selected")?.size ?? 0,
      report: sessionsByEvent.get("report_price_visible")?.size ?? 0,
      plus: sessionsByEvent.get("plus_price_visible")?.size ?? 0,
      either: new Set([
        ...(sessionsByEvent.get("report_price_visible") ?? []),
        ...(sessionsByEvent.get("plus_price_visible") ?? []),
      ]).size,
    },
    quizSteps,
    byDay,
    runs: { total: args.runsTotal, bySource: args.bySource },
    topPlaces: args.topPlaces,
    revenue: {
      totalCents: args.totalCents,
      unlocks: args.unlockCount,
      aovCents: args.unlockCount > 0 ? Math.round(args.totalCents / args.unlockCount) : 0,
    },
    emails: { total: args.emailTotal },
    rates: {
      startToComplete: rate("quiz_start", "quiz_complete") ?? 0,
      completeToPaywall: rate("quiz_complete", "paywall_view") ?? 0,
      paywallToPurchase: rate("paywall_view", "purchase") ?? 0,
      overall: rate("quiz_start", "purchase") ?? 0,
    },
  };
}

// Singleton per process — Supabase when service-role env is present, else in-memory.
const g = globalThis as unknown as { __fypAnalyticsStore?: AnalyticsStore };
export function getAnalyticsStore(): AnalyticsStore {
  if (!g.__fypAnalyticsStore) {
    const db = getSupabaseAdmin();
    g.__fypAnalyticsStore = db ? new SupabaseAnalyticsStore(db) : new InMemoryAnalyticsStore();
  }
  return g.__fypAnalyticsStore;
}
