import { z } from "zod";

// Model output is untrusted. Strip unknown keys and reject invalid signals rather
// than allowing typos, prose or invented fields to silently influence scoring.
export const profileExtractionSchema = z.object({
  lifestyleMode: z.enum(["rooted", "nomadic"]).optional(),
  preferredClimate: z.enum(["tropical", "mediterranean", "temperate", "cold"]).optional(),
  beachMountain: z.enum(["beach", "mountains", "either"]).optional(),
  noiseTolerance: z.enum(["low", "medium", "high"]).optional(),
  outdoorUrban: z.enum(["urban", "outdoor", "balanced"]).optional(),
  workStyle: z.enum(["remote", "hybrid", "onsite"]).optional(),
  communityVibes: z.array(z.enum(["digital-nomad", "startup", "expat", "local"])).max(4).optional(),
  budgetRange: z.enum(["budget", "mid-range", "luxury"]).optional(),
  taxSensitivity: z.enum(["very-sensitive", "somewhat", "not-sensitive"]).optional(),
  safetyPriority: z.enum(["top-priority", "important", "flexible"]).optional(),
  riskTolerance: z.enum(["low", "medium", "high"]).optional(),
  wellnessImportance: z.enum(["high", "medium", "low"]).optional(),
  gymCulture: z.enum(["important", "neutral"]).optional(),
  healthcarePriority: z.enum(["essential", "nice", "low"]).optional(),
  airportImportance: z.enum(["essential", "important", "low"]).optional(),
  mustHaves: z.array(z.enum(["affordable", "safety", "nature", "nightlife", "beach"])).max(5).optional(),
  dealBreakers: z.array(z.enum(["high-crime", "expensive"])).max(2).optional(),
  excludedPlaces: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
  lovedPlaces: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
});

export type ExtractedProfile = z.infer<typeof profileExtractionSchema>;

export const profileRequestSchema = z.object({
  profileText: z.string().trim().min(40).max(12000),
  currentCity: z.string().trim().max(200).optional().default(""),
});
