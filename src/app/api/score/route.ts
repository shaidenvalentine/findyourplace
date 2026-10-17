import { NextRequest, NextResponse } from "next/server";
import { LOCATIONS } from "@/data/locations";
import { buildScoredRun } from "@/lib/buildRun";
import { toFreeRun } from "@/lib/run";
import { putRun } from "@/lib/server/runStore";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getAttributedCreator } from "@/lib/creators/attribution";
import { getCreatorStore } from "@/lib/creators/store";
import { hasScoringPreferences } from "@/lib/match/engine";
import { scoreRequestSchema } from "@/lib/scoringRequestSchema";

/**
 * Authoritative scoring endpoint. Runs the deterministic engine server-side so the
 * client never recomputes (and so we can persist + gate later). Returns the runId +
 * the FREE surface; the locked ranking/circuit/#1-name are stored server-side and
 * never sent until a server-verified unlock.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = scoreRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid scoring inputs" }, { status: 422 });

  if (!hasScoringPreferences(parsed.data.inputs)) {
    return NextResponse.json({ error: "Add a preference such as climate, budget, community or healthcare before finding your matches." }, { status: 422 });
  }

  if (LOCATIONS.length === 0) {
    return NextResponse.json({ error: "No locations to score" }, { status: 500 });
  }

  const run = buildScoredRun({
    runId: crypto.randomUUID(),
    createdAt: Date.now(),
    inputs: parsed.data.inputs,
    source: parsed.data.source,
  });

  // Tag the run with the referring creator (if attribution cookie is set), and log the
  // click as a "link" source so we can see real conversion funnels per creator.
  const creator = await getAttributedCreator();
  if (creator) {
    run.creatorId = creator.id;
    await getCreatorStore().recordClick({ creatorId: creator.id, source: "link", referrer: null });
  }

  await putRun(run);

  // Feed the honest live counter — fire-and-forget, never blocks scoring.
  const db = getSupabaseAdmin();
  if (db) void db.from("quiz_completions").insert({}).then(() => {});

  return NextResponse.json({ runId: run.runId, free: toFreeRun(run) });
}
