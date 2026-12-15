import { createServer } from "vite";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false },
  resolve: { alias: { "@": resolve("src") } }, optimizeDeps: { noDiscovery: true },
});
try {
  const { LOCATIONS } = await vite.ssrLoadModule("/src/data/locations.ts");
  const { rankLocationsV2, scoreCurrentCityV2, fitConstraints } = await vite.ssrLoadModule("/src/lib/match/engine.ts");
  const counts = { profiles: 0, places: LOCATIONS.length, scores: 0, topTies: 0, top99: 0, topConflicts: 0, topOverBudget: 0, topLowBeach: 0 };
  const leaders = new Map();
  const examples = [];
  for (const preferredClimate of ["tropical","mediterranean","temperate","cold"])
  for (const beachMountain of ["beach","mountains","either"])
  for (const budgetRange of ["budget","mid-range","luxury"])
  for (const noiseTolerance of ["low","medium","high"])
  for (const communityVibes of [["digital-nomad"],["local"]])
  for (const mustHaves of [["safety"],["nature"],["nightlife"],["affordable"]]) {
    const p = { preferredClimate, beachMountain, budgetRange, noiseTolerance, communityVibes, mustHaves,
      workStyle: "remote", taxSensitivity: "not-sensitive", safetyPriority: "important" };
    const list = rankLocationsV2(LOCATIONS,p);
    assert.equal(new Set(list.map(r => r.location.id)).size, LOCATIONS.length);
    const top = list[0];
    const city = top.location;
    leaders.set(city.name,(leaders.get(city.name) ?? 0)+1);
    counts.profiles++;
    if (list[1].displayScore === top.displayScore) counts.topTies++;
    if (top.displayScore === 99) counts.top99++;
    if (fitConstraints(city,p).length) counts.topConflicts++;
    if (city.monthly_budget_usd > ({budget:1500,"mid-range":4000}[budgetRange] ?? Infinity)) counts.topOverBudget++;
    if (beachMountain === "beach" && city.beach_access_score < 35) {
      counts.topLowBeach++;
      if (examples.length < 3) examples.push([city.name,city.beach_access_score,preferredClimate,budgetRange,noiseTolerance,mustHaves[0]]);
    }
    list.forEach(({displayScore,rank},i)=>{
      assert.equal(rank,i+1);
      assert(Number.isInteger(displayScore) && displayScore >= 0 && displayScore <= 100);
      if (i) assert(displayScore <= list[i-1].displayScore);
      counts.scores++;
    });
    for (const row of [top,list[counts.profiles % list.length]]) {
      assert.equal(scoreCurrentCityV2(row.location.name,LOCATIONS,p).score,row.displayScore);
    }
  }
  console.log({counts, winners: leaders.size, mostFrequent: [...leaders].sort((a,b)=>b[1]-a[1]).slice(0,5), examples});
} finally {
  await vite.close();
}
