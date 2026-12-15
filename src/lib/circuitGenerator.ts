import type { Location } from "./scoring";
import { fitConstraints, rankLocationsV2 } from "./match/engine";
import type { OnboardingData } from "@/types/onboarding";

export interface CircuitStop {
  location: Location;
  months: string[];
  startMonth: number; // 0-11
  endMonth: number; // 0-11
  reasons: string[];
  activities: string[];
  seasonScore: number;
  /** Absent on older saved circuits. */
  tradeoffs?: string[];
}

export interface AnnualCircuit {
  stops: CircuitStop[];
  totalLocations: number;
  lifestyleMode: "nomadic";
  primaryClimate: string;
  totalCountries: number;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// Northern hemisphere: summer Jun-Aug, winter Dec-Feb
// Southern hemisphere: summer Dec-Feb, winter Jun-Aug
function isSouthernHemisphere(location: Location): boolean {
  return (location.latitude ?? 0) < 0;
}

// Get ideal temperature for a month at a location
function getMonthlyTemp(location: Location, month: number): number {
  const isSouthern = isSouthernHemisphere(location);
  const summerTemp = location.avg_temp_summer ?? 25;
  const winterTemp = location.avg_temp_winter ?? 10;

  // Summer months (local)
  const summerMonths = isSouthern ? [11, 0, 1] : [5, 6, 7]; // Dec-Feb or Jun-Aug
  const winterMonths = isSouthern ? [5, 6, 7] : [11, 0, 1];

  if (summerMonths.includes(month)) return summerTemp;
  if (winterMonths.includes(month)) return winterTemp;

  // Shoulder season - interpolate
  return (summerTemp + winterTemp) / 2;
}

// Generate activities based on location and season
function generateActivities(location: Location, months: number[]): string[] {
  const activities: string[] = [];
  const isSummerMonth = months.some((m) =>
    isSouthernHemisphere(location) ? [11, 0, 1].includes(m) : [5, 6, 7].includes(m)
  );

  if (location.beach_access_score && location.beach_access_score > 70 && isSummerMonth) {
    activities.push("Beach & water sports");
  }
  if (location.mountain_access_score && location.mountain_access_score > 70) {
    // Mountain access does not establish snow cover or ski infrastructure.
    activities.push("Explore mountain trails (check local conditions)");
  }
  if (location.wellness_score && location.wellness_score > 70) {
    activities.push("Wellness & yoga retreats");
  }
  if (location.nightlife_score && location.nightlife_score > 75) {
    activities.push("Vibrant nightlife");
  }
  if (location.outdoor_score && location.outdoor_score > 75) {
    activities.push("Outdoor adventures");
  }
  if (location.startup_ecosystem_score && location.startup_ecosystem_score > 70) {
    activities.push("Coworking & networking");
  }

  return activities.slice(0, 3);
}

// Seasonal averages are coarse dataset estimates, not forecasts or guarantees.
function generateSeasonReasons(location: Location, months: number[]): string[] {
  const reasons: string[] = [];
  if (Number.isFinite(location.avg_temp_summer) && Number.isFinite(location.avg_temp_winter)) {
    const estimates = months.map(month => getMonthlyTemp(location, month));
    const min = Math.round(Math.min(...estimates));
    const max = Math.round(Math.max(...estimates));
    reasons.push(`Dataset seasonal temperature estimate: ${min === max ? min : `${min}–${max}`}°C`);
  }
  // Generic access/quality scores cannot establish entry eligibility, ski
  // conditions, peak beach season, or whether the user's budget is sufficient.
  reasons.push("Check current weather, entry requirements, and costs before booking");
  return reasons;
}

// Main circuit generation function
export function generateAnnualCircuit(locations: Location[], preferences: OnboardingData): AnnualCircuit | null {
  const lifestyleMode = preferences.lifestyleMode;

  // Only generate circuit for nomadic users
  if (lifestyleMode !== "nomadic") {
    return null;
  }

  // Determine number of stops based on preferences
  let targetStops = 3; // Default for seasonal
  if (preferences.locationChangesPerYear === "4-6") targetStops = 5;
  if (preferences.locationChangesPerYear === "6+") targetStops = 6;
  if (lifestyleMode === "nomadic" && !preferences.locationChangesPerYear) targetStops = 4;

  // Apply the same preferences and constraint penalties as the main ranking.
  // Seasonal temperatures are coarse estimates, not a separate universal
  // "ideal weather" score. Missing data stays missing for the shared engine.
  const monthlyScores = new Map<string, number[]>();
  const monthlyTradeoffs = new Map<string, string[][]>();
  for (let month = 0; month < 12; month++) {
    const seasonalLocations = locations.map(location => {
      if (!Number.isFinite(location.avg_temp_summer) || !Number.isFinite(location.avg_temp_winter)) return location;
      const temperature = getMonthlyTemp(location, month);
      return { ...location, avg_temp_summer: temperature, avg_temp_winter: temperature };
    });
    for (const match of rankLocationsV2(seasonalLocations, preferences)) {
      const scores = monthlyScores.get(match.location.id) ?? [];
      scores[month] = match.displayScore;
      monthlyScores.set(match.location.id, scores);
      const warnings = monthlyTradeoffs.get(match.location.id) ?? [];
      warnings[month] = fitConstraints(match.location, preferences).map(failure =>
        failure.reason.replace("Winter temperatures", "Seasonal temperatures").replace("Hot summers", "Seasonal heat")
      );
      monthlyTradeoffs.set(match.location.id, warnings);
    }
  }
  // Preserve shared ranking tie-breaks instead of depending on dataset order.
  const candidates = rankLocationsV2(locations, preferences).map(match => match.location);
  if (!candidates.length) return null;
  targetStops = Math.min(targetStops, candidates.length);

  // Divide year into segments
  const monthsPerStop = Math.floor(12 / targetStops);
  const stops: CircuitStop[] = [];
  const usedLocationIds = new Set<string>();

  for (let i = 0; i < targetStops; i++) {
    const startMonth = i * monthsPerStop;
    const endMonth = i === targetStops - 1 ? 11 : startMonth + monthsPerStop - 1;
    const monthRange = Array.from({ length: endMonth - startMonth + 1 }, (_, idx) => startMonth + idx);

    // Find best location for this period (not already used)
    let bestLocation: Location | null = null;
    let bestScore = -1;

    for (const location of candidates) {
      if (usedLocationIds.has(location.id)) continue;

      const scores = monthlyScores.get(location.id) || [];
      const avgScore = monthRange.reduce((sum, m) => sum + (scores[m] ?? 0), 0) / monthRange.length;

      // Connectivity already contributes when the user expresses that preference.
      const finalScore = avgScore;

      if (finalScore > bestScore) {
        bestScore = finalScore;
        bestLocation = location;
      }
    }

    if (bestLocation) {
      usedLocationIds.add(bestLocation.id);

      stops.push({
        location: bestLocation,
        months: monthRange.map((m) => MONTHS[m]),
        startMonth,
        endMonth,
        reasons: generateSeasonReasons(bestLocation, monthRange),
        activities: generateActivities(bestLocation, monthRange),
        seasonScore: Math.round(bestScore),
        tradeoffs: [...new Set(monthRange.flatMap(month => monthlyTradeoffs.get(bestLocation.id)?.[month] ?? []))],
      });
    }
  }

  // Count unique countries
  const countries = new Set(stops.map((s) => s.location.country));

  // Determine primary climate
  let primaryClimate = "varied";
  if (preferences.preferredClimate) {
    primaryClimate = preferences.preferredClimate;
  }

  return {
    stops,
    totalLocations: stops.length,
    lifestyleMode,
    primaryClimate,
    totalCountries: countries.size,
  };
}

// Get month abbreviation
export function getMonthAbbrev(month: string): string {
  return month.slice(0, 3);
}

// Get month color based on season
export function getSeasonColor(monthIndex: number): string {
  if ([11, 0, 1].includes(monthIndex)) return "from-blue-400 to-cyan-400"; // Winter (N) / Summer (S)
  if ([2, 3, 4].includes(monthIndex)) return "from-green-400 to-emerald-400"; // Spring
  if ([5, 6, 7].includes(monthIndex)) return "from-amber-400 to-orange-400"; // Summer (N) / Winter (S)
  return "from-orange-400 to-red-400"; // Fall
}
