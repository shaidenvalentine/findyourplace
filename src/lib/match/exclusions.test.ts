import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { buildScoredRun } from "@/lib/buildRun";
import { normalizeProfileHeuristic } from "@/lib/profileNormalizer";
import { scoringInputsSchema } from "@/lib/scoringRequestSchema";
import { explicitExclusions } from "./exclusions";
import { rankLocationsV2, scoreCurrentCityV2 } from "./engine";

it.each([
  ["I want to avoid Vietnam.", ["Vietnam"]],
  ["I won't avoid Vietnam.", []],
  ["I don't want to live in the US or Canada.", ["United States","Canada"]],
  ["Anywhere but Bali", ["Bali"]],
  ["Exclude: Portugal, Spain and New York.", ["Portugal","Spain","New York City"]],
  ["I love Georgia. My friend avoids Vietnam. Avoid expensive cities.", []],
  ["I don't want to avoid Bali.", []],
  ["I want to avoid Vietnam if it gets expensive.", []],
  ["Avoid Bosnia and Herzegovina.", ["Bosnia and Herzegovina"]],
] as const)("understands explicit exclusions in %s", (text,expected) => {
  expect(explicitExclusions(text)).toEqual(expected);
});

it("honors a geographic exclusion on the preview, ranking and every month of the circuit", () => {
  const {inputs} = normalizeProfileHeuristic("I work remotely. I want a tropical climate. I need the beach. I am on a tight budget. I want to avoid Vietnam.", "Da Nang");
  const run = buildScoredRun({runId:"synthetic",createdAt:1,source:"words",inputs:{...inputs,lifestyleMode:"nomadic"}});
  expect(run.ranking).toHaveLength(LOCATIONS.filter(p=>p.country!=="Vietnam").length);
  expect(run.ranking.some(p=>p.country==="Vietnam")).toBe(false);
  expect(run.topTease.score).toBe(run.ranking[0].totalScore);
  expect(run.currentCityFit.score).toBe(scoreCurrentCityV2("Da Nang",LOCATIONS,inputs).score);
  expect(run.circuit?.stops).toHaveLength(4);
  expect(run.circuit?.stops.some(s=>s.location.country==="Vietnam")).toBe(false);
});

it("excludes Bali's sublocations, retaining other Indonesian destinations",()=>{
  const list=rankLocationsV2(LOCATIONS,{excludedPlaces:["Bali"],preferredClimate:"tropical"}).map(r=>r.location.name);
  for(const n of ["Bali","Ubud","Canggu"]) expect(list).not.toContain(n);
  expect(list).toContain("Lombok");
  expect(scoringInputsSchema.safeParse({excludedPlaces:["free text"]}).success).toBe(false);
});

it("preserves the rhythm preference when nightlife is important for both profiles",()=>{
  const rank=(noiseTolerance:"high"|"low")=>rankLocationsV2(LOCATIONS,{noiseTolerance,mustHaves:["nightlife"]});
  expect(rank("low").map(r=>r.location.id)).not.toEqual(rank("high").map(r=>r.location.id));
  const at=(noiseTolerance:"high"|"low")=>scoreCurrentCityV2("New York City",LOCATIONS,{noiseTolerance,mustHaves:["nightlife"]}).score;
  expect(at("high")).toBeGreaterThan(at("low"));
});
