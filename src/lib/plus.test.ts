import {it,expect} from "vitest";
import {defaultPlan} from "./planner";
import {LOCATIONS} from "@/data/locations";
import {baseline,monthlyPlan} from "./plus";

it("keeps a saved estimate, reports changes honestly and uses opposite local seasons",()=>{
  const saved=baseline(defaultPlan,LOCATIONS);
  saved[defaultPlan.ids[0]]=saved[defaultPlan.ids[0]]!-125;
  const {shortlist}=monthlyPlan(LOCATIONS,defaultPlan,saved);
  expect(shortlist.map(r=>r.change)).toEqual([125,0,0]);
  expect(shortlist[0].temperature).toBe(shortlist[0].place.avg_temp_winter);
  expect(shortlist[2].temperature).toBe(shortlist[2].place.avg_temp_summer);
});
it("rotates affordable alternatives by month and excludes the current shortlist",()=>{
  for(const priority of ["walkability_score","beach_access_score","mountain_access_score"] as const){
    const p={...defaultPlan,ceiling:1600,priority};
    const seen=new Set();
    for(const m of [1,2,3]){
      const {picks}=monthlyPlan(LOCATIONS,p,{},new Date(Date.UTC(2026,m,1)));
      expect(picks).toHaveLength(3);
      for(const r of picks){
        expect(r.balance).toBeGreaterThanOrEqual(0);
        expect(r.metric).toBe(r.place[priority]);
        expect(p.ids).not.toContain(r.place.id);
        seen.add(r.place.id);
      }
    }
    expect(seen.size).toBe(9);
  }
});
it("never fills an empty budget result with unaffordable picks",()=>{
  expect(monthlyPlan(LOCATIONS,{...defaultPlan,ceiling:1},{}).picks).toEqual([]);
});
