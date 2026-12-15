import { placeNames } from "./match/exclusions";
import { z } from "zod";
import { profileExtractionSchema } from "./profileExtractionSchema";

// Only supported structured preferences may enter saved runs. Raw biographies,
// arbitrary client fields and entitlement flags are intentionally stripped.
export const scoringInputsSchema = profileExtractionSchema.extend({
  excludedPlaces: z.array(z.string().refine(name => placeNames.has(name))).max(10).optional(),
  currentCity: z.string().trim().max(200).optional(),
  peopleDensity: z.enum(["dense", "mid", "spacious"]).optional(),
  cultureTolerance: z.enum(["important", "somewhat", "neutral", "not-important"]).optional(),
  locationChangesPerYear: z.enum(["3-4", "4-6", "6+"]).optional(),
  airportConnectivity: z.string().max(100).optional(),
  travelFrequency: z.string().max(100).optional(),
  lgbtqFriendliness: z.string().max(100).optional(),
  taxResidenceCountry: z.string().trim().max(100).optional(),
  annualIncomeBand: z.enum(["<50k", "50-100k", "100-200k", "200-500k", "500k+"]).optional(),
  isUsCitizen: z.boolean().optional(),
  hasInvestmentIncome: z.boolean().optional(),
});

export const scoreRequestSchema = z.object({
  inputs: scoringInputsSchema,
  source: z.enum(["quiz", "ai-profile", "words"]).optional().default("quiz"),
});

export const refineRequestSchema = z.object({
  runId: z.uuid(),
  inputs: scoringInputsSchema.optional(),
  additionalInputs: scoringInputsSchema.optional().default({}),
});

export const checkoutRequestSchema = z.object({
  runId: z.uuid(),
  email: z.email().max(254).optional(),
  // The paywall sends null when its local result cache is unavailable.
  inputs: scoringInputsSchema.nullish(),
});
