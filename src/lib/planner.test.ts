import { expect, it } from "vitest";
import { LOCATIONS } from "@/data/locations";
import { defaultPlan, parsePlan, comparePlaces, toPlanPlace } from "./planner";
const examples = defaultPlan.ids.map(id => toPlanPlace(LOCATIONS.find(p => p.id === id)!));
const keys = new Set(LOCATIONS.map(p => p.id));

it("compares only places within the user's monthly ceiling and keeps the real cost gap", () => {
  expect(comparePlaces(examples,defaultPlan).leaders).toEqual(["Lisbon"]);
  const low = comparePlaces(examples,{ ...defaultPlan,ceiling:1500 });
  expect(low.leaders).toEqual(["Bali"]);
  expect(low.rows.map(r => r.balance)).toEqual([-800,0,-300]);
  expect(comparePlaces(examples,{...defaultPlan,ceiling:500}).leaders).toEqual([]);
});
it("retains ties and treats unknown budgets and scores as missing", () => {
  const tied = examples.map(p => ({...p,walkability_score:50}));
  expect(comparePlaces(tied,defaultPlan).leaders).toHaveLength(3);
  expect(comparePlaces([{...tied[0],monthly_budget_usd:null},{...tied[1],walkability_score:null}],defaultPlan).leaders).toEqual([]);
});
it("uses opposite local seasons without making up monthly figures", () => {
  expect(comparePlaces(examples,defaultPlan).rows.map(r=>r.temperature)).toEqual([12,30,26]);
  expect(comparePlaces(examples,{...defaultPlan,season:"jul"}).rows.map(r=>r.temperature)).toEqual([28,29,13]);
  expect(comparePlaces([{...examples[0],latitude:null}],defaultPlan).rows[0].temperature).toBeNull();
});
it("restores a valid list without accepting private inputs or corrupt, unknown or duplicate entries", () => {
  expect(parsePlan({...defaultPlan,runId:"private"},keys)).toEqual(defaultPlan);
  for(const data of [{ceiling:0},{ceiling:Infinity},{priority:"__proto__"},{ids:["x","x","y"]},{season:"aug"},{ids:[...defaultPlan.ids,"z"]}])
    expect(parsePlan({...defaultPlan,...data},keys)).toBeNull();
});
