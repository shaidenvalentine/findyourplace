import "server-only";
import type { ScoredRun } from "@/lib/run";

// Render the saved snapshot. Do not expose questionnaire inputs, account identifiers
// or private result URLs in the offline file.
export function resultReport(run: ScoredRun) {
  const lines = [
    "FIND YOUR PLACE", new Date(run.createdAt).toISOString().slice(0, 10),
    "", run.personality.archetype, run.personality.blurb,
    "", "Your ranked places", "Scores describe fit with your answers. They are not probabilities.",
  ];
  for (const place of run.ranking) {
    lines.push("", `${place.rank}. ${place.name}, ${place.country} — ${place.totalScore}/100`);
    for (const why of place.reasons ?? []) lines.push("  + " + why);
    for (const caution of place.tradeoffs ?? []) lines.push("  • " + caution);
    lines.push("  " + (place.categoryScores ?? []).map(c => c.label + " " + c.score).join(" · "));
  }
  if (run.circuit?.stops?.length) {
    lines.push("", "Your year in places");
    for (const stop of run.circuit.stops) {
      lines.push("", stop.months.join(", ") + " — " + stop.location.name, ...stop.reasons, ...(stop.tradeoffs ?? []));
    }
  }
  return lines.join("\r\n");
}
