"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { logEvent } from "@/lib/analytics";
import { defaultPlan, parsePlan, PLAN_KEY } from "@/lib/planner";
import { LOCATIONS } from "@/data/locations";
import type { RankedPlace } from "@/lib/run";

export function PlanMatches({ ranking }: { ranking: RankedPlace[] }) {
  const router = useRouter();
  const [replace, setReplace] = useState(false);
  const [failed, setFailed] = useState(false);
  const ids = ranking.slice(0, 3).map(p => p.id);
  const all = new Set(LOCATIONS.map(p => p.id));
  if (ids.length < 3 || ids.some(id => !all.has(id))) return null;

  function compare() {
    try {
      const saved = localStorage.getItem(PLAN_KEY);
      if (saved && !replace) { setReplace(true); return; }
      let prior = null;
      try { prior = saved && parsePlan(JSON.parse(saved), all); }
      catch { /* The customer confirmed replacement of unreadable browser data. */ }
      localStorage.setItem(PLAN_KEY, JSON.stringify({...(prior || defaultPlan),ids}));
      logEvent("planner_save");
      router.push("/planner?source=report");
    } catch { setFailed(true); }
  }

  return (
    <section className="glass rounded-2xl p-5">
      <h2 className="text-lg font-semibold">Compare your top three</h2>
      <p className="my-3 text-sm text-muted-foreground">Save {ranking.slice(0,3).map(p => p.name).join(", ")} in this browser to compare costs and seasons. Your report stays the same.</p>
      {replace && <p role="status" className="mb-3 text-sm">Replace the three places in your existing shortlist?</p>}
      {failed ? <p role="alert">Couldn’t save here. <Link className="underline" href="/planner">Open the planner</Link></p> :
        <div className="flex flex-wrap gap-2">
          <Button variant="gradient" onClick={compare}>{replace ? "Replace shortlist" : "Save and compare"} <ArrowRight /></Button>
          {replace && <Button variant="outline" onClick={() => setReplace(false)}>Cancel</Button>}
        </div>}
    </section>
  );
}
