import { NextRequest, NextResponse } from "next/server";
import { getRun, getUnlock, putRun } from "@/lib/server/runStore";
import { buildScoredRun } from "@/lib/buildRun";
import { toFreeRun } from "@/lib/run";
import { z } from "zod";
import { scoringInputsSchema } from "@/lib/scoringRequestSchema";
import { hasScoringPreferences } from "@/lib/match/engine";
import type { OnboardingData } from "@/types/onboarding";

/**
 * Returns a run's FREE surface always, and the LOCKED payload (full ranking +
 * annual circuit + the named #1) ONLY when the server confirms the run is unlocked.
 *
 * Serverless robustness: the in-memory runStore is per-lambda-instance, so a cold
 * lambda may not have the run. Both GET and POST work — POST lets the client send its
 * cached inputs as a fallback so any lambda can rebuild the run deterministically.
 * Result: no more "run error on first try" cold-start race.
 */
async function handleResult(runId: string, fallbackInputs?: OnboardingData) {
  if (!z.uuid().safeParse(runId).success) {
    return NextResponse.json({ error: "Invalid result ID" }, { status: 422 });
  }
  let run = await getRun(runId);

  // Cold-lambda fallback: rebuild from the client's cached inputs.
  if (!run && fallbackInputs) {
    if (!hasScoringPreferences(fallbackInputs)) {
      return NextResponse.json({ error: "Add a preference before rebuilding your matches." }, { status: 422 });
    }
    run = buildScoredRun({
      runId,
      createdAt: Date.now(),
      inputs: fallbackInputs,
      source: "quiz",
    });
    await putRun(run);
  }

  if (!run) {
    return NextResponse.json({ error: "Run not found or expired" }, { status: 404 });
  }

  const unlocked = await getUnlock(runId);
  const free = toFreeRun(run);
  if (!unlocked) return NextResponse.json({ free, unlocked: false });
  if (!run.ranking?.length) return NextResponse.json({ error: "Incomplete result" }, { status: 503 });
  return NextResponse.json({
    free,
    unlocked: true,
    amountCents: unlocked.amountCents,
    locked: { ranking: run.ranking, circuit: run.circuit },
  });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  return handleResult(runId);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    // Preserve body-free POST as the existing GET-equivalent contract.
    return handleResult(runId);
  }
  const parsed = z.object({ inputs: scoringInputsSchema.nullish() }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid result recovery inputs" }, { status: 422 });
  }
  return handleResult(runId, parsed.data.inputs ?? undefined);
}
