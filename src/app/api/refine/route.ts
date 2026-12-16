import { config } from "@/lib/server/membership";
import { plusAccess } from "@/lib/server/reportAccess";
import { reportOwner } from "@/lib/server/memberReports";
import { NextRequest, NextResponse } from "next/server";
import { buildScoredRun } from "@/lib/buildRun";
import { toFreeRun } from "@/lib/run";
import { getLocationById } from "@/data/locations";
import { computeTaxComparison } from "@/lib/tax";
import { getRun, putRun, isUnlocked } from "@/lib/server/runStore";
import type { OnboardingData } from "@/types/onboarding";
import { hasScoringPreferences } from "@/lib/match/engine";
import { refineRequestSchema } from "@/lib/scoringRequestSchema";

/**
 * Re-scores an existing run with additional deep-quiz answers. Merges the new inputs,
 * rebuilds the full run server-side (same engine as /api/score), and persists it under
 * the SAME runId — only before unlock. Tax estimates always reference the saved destination.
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

  const mode = config();
  const saved = existing && mode && await reportOwner(runId,mode.sandbox);
  if (saved && !await isUnlocked(runId) && !await plusAccess(runId)) {
    return NextResponse.json({error:"Start a new quiz to change these preferences."},{status:403});
  }
  // An estimate must reference the exact saved winner, even after an engine update.
  // Ignore the implicit taxSensitivity sent by older tax forms.
  const { annualIncomeBand, taxResidenceCountry, isUsCitizen, hasInvestmentIncome } = body.additionalInputs;
  if (existing && annualIncomeBand && taxResidenceCountry) {
    const destination = getLocationById(existing.ranking[0]?.id);
    if (!destination || destination.country !== existing.ranking[0].country) {
      return NextResponse.json({ error: "We can’t compare taxes for this saved place." }, { status: 409 });
    }
    const inputs = { ...existing.inputs, annualIncomeBand, taxResidenceCountry, isUsCitizen, hasInvestmentIncome };
    const snapshot = { ...existing, inputs, taxComparison: computeTaxComparison(inputs, destination) };
    await putRun(snapshot);
    return NextResponse.json({ free: toFreeRun(snapshot) });
  }
  if (existing && (saved || await isUnlocked(runId))) {
    return NextResponse.json({ error: "Your report is unlocked. Refresh to view your saved ranking." }, { status: 409 });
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
