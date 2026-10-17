import { NextRequest, NextResponse } from "next/server";
import { buildScoredRun } from "@/lib/buildRun";
import { toFreeRun } from "@/lib/run";
import { getRun, putRun } from "@/lib/server/runStore";
import type { OnboardingData } from "@/types/onboarding";
import { hasScoringPreferences } from "@/lib/match/engine";
import { refineRequestSchema } from "@/lib/scoringRequestSchema";

/**
 * Re-scores an existing run with additional deep-quiz answers. Merges the new inputs,
 * rebuilds the full run server-side (same engine as /api/score), and persists it under
 * the SAME runId — so confidence climbs and the match sharpens without ever changing the
 * gate. Unlock state lives in a separate ledger and is preserved across refinement.
 */
export async function POST(req: NextRequest) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = refineRequestSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid refinement inputs" }, { status: 422 });
  const body = parsed.data;
  const runId = body.runId;
  const existing = await getRun(runId);
  if (!existing && !body.inputs) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 });
  }

  // Validate the merged preferences before building or overwriting any result.
  // A cache-only recovery may gain its first scoring signal in this refinement.
  const mergedInputs: OnboardingData = { ...(existing?.inputs ?? body.inputs), ...body.additionalInputs };
  if (!mergedInputs.currentCity && existing?.currentCity) mergedInputs.currentCity = existing.currentCity;
  if (!hasScoringPreferences(mergedInputs)) {
    return NextResponse.json({ error: "Add a preference such as climate, budget, community or healthcare before refining your matches." }, { status: 422 });
  }

  const updated = buildScoredRun({
    runId,
    createdAt: existing?.createdAt ?? Date.now(),
    inputs: mergedInputs,
    source: existing?.source ?? "quiz",
  });
  updated.creatorId = existing?.creatorId;

  await putRun(updated);
  return NextResponse.json({ free: toFreeRun(updated) });
}
