import { explicitExclusions } from "./match/exclusions";
import type { ExtractedProfile } from "./profileExtractionSchema";
import type { OnboardingData } from "@/types/onboarding";

export interface NormalizedProfile {
  inputs: OnboardingData;
  readback: { key: string; label: string; value: string }[];
}

/**
 * Deterministic, dependency-free extractor that maps a freeform AI-written profile
 * into structured scoring inputs. Used as the always-available path and as the
 * fallback when no LLM key is configured. Operates on text only; the caller must
 * never log or persist the raw profile (see CLAUDE.md privacy guardrail).
 */
export function normalizeProfileHeuristic(text: string, currentCity: string): NormalizedProfile {
  const t = ` ${text.toLowerCase().replace(/[’‘]/g, "'")} `;
  // This fallback cannot reliably interpret arbitrary prose. Prefer omission to
  // reversing a dislike or inventing a preference from a substring (sea/research).
  // Ambiguous negative clauses are left for the editable preference review.
  const clauses = t.split(/[.!?;\n]|\bbut\b/);
  const negative = /\b(?:not|never|no|hate|hates|dislike|dislikes|avoid|avoids|avoiding|without|[a-z]+n't|cannot)\b/;
  const affirmative = clauses
    .map(clause => clause.split(/,\s*(?:and\s+)?(?:avoid|avoiding)\b/, 1)[0])
    .filter(clause => !negative.test(clause.replace(/\bnot only\b/g, "")));
  const has = (...words: string[]) => words.some(w => {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`\\b${escaped}\\b`);
    return affirmative.some(c => pattern.test(c));
  });
  const inputs: ExtractedProfile & { currentCity: string } = { currentCity };

  const excluded = explicitExclusions(text);
  if (excluded.length) inputs.excludedPlaces = excluded;

  // 9 — movement / lifestyle mode
  if (has("nomad", "travel constantly", "always moving", "digital nomad", "roam")) inputs.lifestyleMode = "nomadic";
  else if (has("rooted", "settle", "one place", "home base", "put down roots")) inputs.lifestyleMode = "rooted";

  // Climate drives seasonal penalties. Require weather context for words that
  // also describe food, work or travel. A winter mention alone gives no target.
  const climates = new Set<NonNullable<ExtractedProfile["preferredClimate"]>>();
  const climateWords = [
    ["tropical", "tropical|hot|warm|humid"],
    ["mediterranean", "mediterranean|mild"],
    ["temperate", "temperate|moderate"],
    ["cold", "cold|snowy|crisp"],
  ] as const;
  const climateClauses = affirmative.map(c => c.trim().replace(/\s+/g, " "));
  const alternatives = climateWords.map(([, words]) => words).join("|");
  for (const [climate, words] of climateWords) {
    const weather = new RegExp(
      `\\b(?:${words})(?: (?:or|and) (?:${alternatives}))? (?:climates?|weather|temperatures?)\\b`,
    );
    const label = new RegExp(`^(?:(?:my )?(?:preferred )?climate(?: is |: ?))?(?:${words})$`);
    if (climateClauses.some(c => weather.test(c) || label.test(c))) climates.add(climate);
  }
  for (const c of climateClauses) {
    if (/\b(?:tropical (?:places|regions|beach(?:es)?|islands?)|somewhere tropical|the tropics)\b/.test(c)) climates.add("tropical");
    if (/\b(?:temperate (?:places|regions)|somewhere temperate)\b/.test(c)) climates.add("temperate");
    if (/\b(?:four|4) (?:distinct )?seasons\b(?! (?:hotel|resort|brand|property)\b)/.test(c)) climates.add("temperate");
    if (/\bbeach weather\b/.test(c)) climates.add("tropical");
    if (/^(?:(?:i|we) (?:like|love|prefer|want|enjoy|need) (?:the )?)?(?:snow|winter|cold|cold winters|snowy winters)$/.test(c)) climates.add("cold");
  }
  // There is no multi-choice climate field. Let the customer resolve conflicts.
  if (climates.size === 1) inputs.preferredClimate = [...climates][0];

  // Direct comparisons name the rejected alternative too. Only interpret a
  // complete contrast, so "I travel from the coast to the mountains" stays neutral.
  const beach = "(?:beach(?:es)?|ocean|coast|sea|surf(?:ing)?|coastal (?:towns?|cities|city|villages?))";
  const mountain = "(?:mountains?|hiking|ski(?:ing)?|trails?|alpine)";
  const terrain = `(?:${beach}|${mountain})`;
  const comparison = new RegExp(
    `^(?:(?:i|we) )?(?:(?:would )?choose|prefer) (?:the )?(${terrain}) (?:to|over|rather than) (?:the )?${terrain}$`,
  );
  const contrast = new RegExp(
    `^(?:(?:i|we) )?(?:like|love|want|prefer|enjoy) (?:the )?(${terrain}),? (?:not|rather than) (?:the )?${terrain}$`,
  );
  const choice = new Set<"beach" | "mountains">();
  const beachPattern = new RegExp(`\\b${beach}\\b`);
  for (const clause of clauses) {
    const value = clause.trim().replace(/\s+/g, " ");
    const selected = (value.match(comparison) ?? value.match(contrast))?.[1];
    if (selected) choice.add(beachPattern.test(selected) ? "beach" : "mountains");
  }

  // Keep mutually acceptable options distinct from contradictory comparisons.
  const mountainPattern = new RegExp(`\\b${mountain}\\b`);
  const wantsBeach = affirmative.some(c => beachPattern.test(c.replace(/\bsurf(?:ing)? (?:the )?(?:web|internet|net)\b/g, "")));
  const wantsMountains = affirmative.some(c => mountainPattern.test(c));
  if (choice.size === 1) inputs.beachMountain = [...choice][0];
  else if (!choice.size) {
    if (wantsBeach && wantsMountains) inputs.beachMountain = "either";
    else if (wantsBeach) inputs.beachMountain = "beach";
    else if (wantsMountains) inputs.beachMountain = "mountains";
  }

  // 3 — rhythm / noise
  if (has("quiet", "slow", "calm", "peaceful", "introvert")) inputs.noiseTolerance = "low";
  else if (has("nightlife", "party", "vibrant", "energy", "buzzing")) inputs.noiseTolerance = "high";
  if (has("urban", "city life", "walkable")) inputs.outdoorUrban = "urban";

  // 4 — work
  // Freelance describes employment, not whether the work can be done remotely.
  // Likewise, remote scenery or remotely operated equipment says nothing about
  // employment. Attach remoteness to work before using it to rank destinations.
  const remoteEmployment = affirmative.some(c =>
    /\b(?:remote (?:work|worker|job|role)|(?:work|working|freelance|freelancing) (?:fully |entirely )?remotely|(?:work|job|role) is (?:fully |entirely )?remote)\b/.test(c));
  if (remoteEmployment || has("work from anywhere", "online business")) inputs.workStyle = "remote";
  // 5 — community
  const vibes: NonNullable<ExtractedProfile["communityVibes"]> = [];
  if (has("nomad", "nomads", "remote community", "coworking")) vibes.push("digital-nomad");
  if (has("founder", "founders", "startup scene", "builders")) vibes.push("startup");
  if (has("expat", "expats", "expatriate community", "international community", "international crowd", "international social scene")) vibes.push("expat");
  if (has("local culture", "locals", "local community")) vibes.push("local");
  if (vibes.length) inputs.communityVibes = vibes;

  // 6 — money / tax
  if (has("tight budget", "affordable", "cheap", "frugal", "stretch my budget", "stretch our budget", "stretch my money", "stretch my dollar")) inputs.budgetRange = "budget";
  // This enum means no spending ceiling in the quiz, not premium taste or a
  // high-but-unspecified amount. Leave ambiguous amounts for preference review.
  else if (has("unlimited budget", "budget is unlimited", "unrestricted budget")) inputs.budgetRange = "luxury";
  // Recognize explicit indifference before the positive tax keyword. Keep the
  // negation tied to taxes so unrelated preferences cannot reverse this signal.
  const taxText = t.replace(/[’‘]/g, "'");
  const taxIsNotPriority = [
    /\b(?:low[- ]+)?tax(?:es|ation)?\s+(?:(?:is|are)\s+not|isn't|aren't)\s+(?:(?:a|an|the|my|top|major|big|high)\s+)*(?:priorit(?:y|ies)|concerns?|factors?|important)\b/,
    /\b(?:low[- ]+)?tax(?:es|ation)?\s+(?:do(?:es)?\s+not|don't|doesn't)\s+matter\b/,
    /\b(?:do\s+not|don't)\s+care\s+about\s+(?:low\s+)?tax(?:es|ation)?\b/,
    /\bnot\s+(?:particularly\s+|very\s+)?tax[- ]sensitive\b/,
  ].some((pattern) => pattern.test(taxText));
  if (taxIsNotPriority) inputs.taxSensitivity = "not-sensitive";
  else if (affirmative.some(c => /\b(?:low[- ]+)?tax(?:es|ation)?(?: optimization)?\s+(?:(?:is|are)\s+)?(?:(?:a|my|top)\s+)*(?:important|priority|essential|matter)|\btax[- ]sensitive\b|\b(?:want|need|prefer)\s+(?:a\s+)?tax[- ]free\b/.test(c))) {
    inputs.taxSensitivity = "very-sensitive";
  }

  // 7 — temperament
  if (has("risk-averse", "stability", "cautious")) inputs.riskTolerance = "low";

  // 8 — wellness / health
  if (has("fitness", "gym", "yoga", "wellness", "health-conscious", "active")) {
    inputs.wellnessImportance = "high";
    inputs.gymCulture = "important";
  }
  // A profession or incidental health mention is not a relocation requirement.
  // Keep intensity attached to care itself rather than borrowing another need.
  const carePriority = (priority: string) => affirmative.some(c =>
    new RegExp(`\\b(?:healthcare|medical care|health care)(?: access)?\\s+(?:is\\s+)?(?:${priority})\\b`).test(c));
  if (carePriority("essential|non-negotiable")) inputs.healthcarePriority = "essential";
  else if (carePriority("important|nice[- ]to[- ]have")) inputs.healthcarePriority = "nice";

  // safety
  if (has("safe", "safety", "low crime", "secure neighborhood", "secure neighbourhood", "secure city", "secure area")) inputs.safetyPriority = "top-priority";

  // travel connectivity
  const airportPriority = (priority: string) => affirmative.some(c =>
    new RegExp(`\\b(?:major airport|airport(?: access| connectivity)?)\\s+(?:is\\s+)?(?:${priority})\\b`).test(c));
  if (has("fly often", "frequent flyer") || airportPriority("essential|non-negotiable")) inputs.airportImportance = "essential";
  else if (airportPriority("important|nice to have")) inputs.airportImportance = "important";

  // 10 — non-negotiables
  const mustHaves: NonNullable<ExtractedProfile["mustHaves"]> = [];
  if (has("must be affordable", "affordability is essential", "affordability is non-negotiable")) mustHaves.push("affordable");
  if (has("must be safe", "safety is non-negotiable", "safety is essential")) mustHaves.push("safety");
  if (has("nature is essential", "need nature", "nature is non-negotiable")) mustHaves.push("nature");
  if (has("beach is non-negotiable", "beach is essential", "must be near a beach", "must have beach access")) mustHaves.push("beach");
  if (mustHaves.length) inputs.mustHaves = [...new Set(mustHaves)].slice(0, 3);

  // Avoidance clauses were excluded from positive preference matching above.
  // Recover only complete, unambiguous statements for supported deal-breakers;
  // do not guess at conditional, historical or third-party preferences.
  const dealBreakers: NonNullable<ExtractedProfile["dealBreakers"]> = [];
  const risk = "(expensive|unsafe|high[- ]crime)";
  const place = "(?:places|cities|areas|destinations)";
  // A pair can share a noun ("unsafe or expensive cities") or use one each.
  const avoidance = new RegExp(
    `^(?:(?:i|we|she|he|they) )?(?:avoids?|(?:wants?|needs?) to avoid|must avoid) ` +
    `${risk}(?:(?: ${place})? (?:and|or) ${risk})? ${place}$`,
  );
  for (const clause of clauses) {
    const match = clause.trim().replace(/\s+/g, " ").match(avoidance);
    if (!match) continue;
    for (const term of match.slice(1)) {
      if (term) dealBreakers.push(term === "expensive" ? "expensive" : "high-crime");
    }
  }
  if (dealBreakers.length) inputs.dealBreakers = [...new Set(dealBreakers)];

  return { inputs, readback: buildReadback(inputs) };
}

export function buildReadback(inputs: OnboardingData): { key: string; label: string; value: string }[] {
  const rows: { key: string; label: string; value: string }[] = [];
  const push = (key: keyof OnboardingData, label: string, map?: Record<string, string>) => {
    const raw = inputs[key];
    if (raw === undefined || raw === null || (Array.isArray(raw) && raw.length === 0)) return;
    const val = Array.isArray(raw) ? raw.join(", ") : String(raw);
    rows.push({ key: String(key), label, value: map?.[val] ?? prettify(val) });
  };
  push("currentCity", "Lives in");
  push("excludedPlaces", "Excluded places");
  push("lifestyleMode", "Lifestyle");
  push("preferredClimate", "Climate");
  push("beachMountain", "Drawn to");
  push("noiseTolerance", "Daily rhythm", { low: "Quiet & calm", medium: "Walkable buzz", high: "Energy & nightlife" });
  push("workStyle", "Work");
  push("communityVibes", "People");
  push("budgetRange", "Budget", { budget: "Under ~$1,500/month", "mid-range": "~$2,000–4,000/month", luxury: "No real ceiling" });
  push("taxSensitivity", "Taxes matter");
  push("safetyPriority", "Safety");
  push("wellnessImportance", "Wellness");
  push("mustHaves", "Non-negotiables");
  return rows;
}

function prettify(s: string): string {
  return s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
