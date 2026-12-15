import { explicitExclusions } from "@/lib/match/exclusions";
import { NextRequest, NextResponse } from "next/server";
import { normalizeProfileHeuristic, buildReadback, type NormalizedProfile } from "@/lib/profileNormalizer";
import type { OnboardingData } from "@/types/onboarding";
import { profileExtractionSchema, profileRequestSchema } from "@/lib/profileExtractionSchema";

/**
 * Normalizes a pasted, AI-written personal profile into structured scoring inputs.
 *
 * PRIVACY (CLAUDE.md guardrail): the raw profile is sensitive. We process it in
 * memory only, extract just the scoring signal, NEVER log its contents, and never
 * persist the raw text. If ANTHROPIC_API_KEY is set we use the model for a richer
 * parse; otherwise the deterministic heuristic runs (so the path always works).
 */
export const runtime = "nodejs";

const EXTRACT_KEYS = `lifestyleMode(rooted|nomadic), preferredClimate(tropical|mediterranean|temperate|cold), beachMountain(beach|mountains|either), noiseTolerance(low|medium|high), outdoorUrban(urban|outdoor|balanced), workStyle(remote|hybrid|onsite), communityVibes(array of digital-nomad|startup|expat|local), budgetRange(budget|mid-range|luxury), taxSensitivity(very-sensitive|somewhat|not-sensitive), safetyPriority(top-priority|important|flexible), riskTolerance(low|medium|high), wellnessImportance(high|medium|low), gymCulture(important|neutral), healthcarePriority(essential|nice|low), airportImportance(essential|important|low), mustHaves(array of affordable|safety|nature|nightlife|beach), dealBreakers(array of high-crime|expensive), lovedPlaces(array of specific place names the person has loved, felt at home in, or keeps returning to)`;

async function normalizeWithLLM(text: string, currentCity: string): Promise<NormalizedProfile | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  // Never let a slow model hang the user on "Reading your profile…". Abort after 9s and
  // let the caller fall through to the always-available heuristic.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001",
        max_tokens: 1024,
        system:
          "You extract structured relocation-preference signals from a personal profile. " +
          "Return ONLY a JSON object whose keys are a subset of: " +
          EXTRACT_KEYS +
          ". Extract only explicitly supported preferences. Respect negation and distinguish current circumstances from desired preferences. A mention of a place is not evidence they love it. Do not infer budget from wanting value or promote a preference to a non-negotiable without explicit evidence. Budget labels refer to monthly living expenses: budget means under about USD 1500, mid-range means about USD 2000-4000, and luxury means explicitly no spending ceiling. Premium taste, luxury-industry employment and an unspecified high budget do not establish an unlimited budget. Freelance employment does not establish remote work. Sunshine alone does not establish a temperature preference or Mediterranean climate, and must not override an explicit cold or four-season preference. Omit ambiguous, contradictory or unsupported fields. No prose, no markdown.",
        messages: [{ role: "user", content: text.slice(0, 12000) }],
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const raw = data?.content?.[0]?.text ?? "";
    const jsonStr = raw.replace(/```json\n?|\n?```/g, "").trim();
    const parsed = profileExtractionSchema.parse(JSON.parse(jsonStr));
    // Geographic vetoes must be grounded in the original text or added in review.
    const inputs: OnboardingData = { ...parsed, currentCity };
    delete inputs.excludedPlaces;
    const excluded = explicitExclusions(text);
    if (excluded.length) inputs.excludedPlaces = excluded;
    return { inputs, readback: buildReadback(inputs) };
  } catch {
    return null; // any failure (incl. timeout abort) → caller falls back to heuristic
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const request = profileRequestSchema.safeParse(body);
  if (!request.success) {
    return NextResponse.json(
      { error: "Paste a profile between 40 and 12,000 characters and a city name under 200 characters." },
      { status: 422 }
    );
  }
  const { profileText, currentCity } = request.data;

  const llm = await normalizeWithLLM(profileText, currentCity);
  const result = llm ?? normalizeProfileHeuristic(profileText, currentCity);

  // Note: we deliberately return ONLY the structured signal + readback, never echo raw text.
  return NextResponse.json({ inputs: result.inputs, readback: result.readback, usedModel: Boolean(llm) });
}
