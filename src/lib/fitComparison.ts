/** Derive comparison language from the scores shown, including older saved runs. */
export function fitComparisonHeadline(current: number, recommended: number, alreadyHome = false, topGain?: { label: string; delta: number }): string {
  if (alreadyHome) return "You might already be living in your place.";
  const delta = recommended - current;
  if (delta < 0) return "Your current city scores higher on fit than this recommendation.";
  if (delta === 0) return "A dead heat on fit — the difference is in the details.";
  const hasLeap = topGain && topGain.delta >= 3;
  if (delta >= 8) return hasLeap
    ? `Your fit jumps +${delta} — biggest leap: ${topGain.label.toLowerCase()}.`
    : `Your fit jumps +${delta} over where you are now.`;
  return hasLeap
    ? `A real step up — especially ${topGain.label.toLowerCase()}.`
    : "A real step up from where you are now.";
}

/** Explain the score difference without predicting real-world outcomes. */
export function categoryComparisonNote(delta: number): string {
  if (delta === 0) return "Same category score";
  if (Math.abs(delta) <= 2) return "Similar category scores";
  return delta > 0
    ? "Higher score for your stated preferences"
    : "Lower score for your stated preferences";
}
