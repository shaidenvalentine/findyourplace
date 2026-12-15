import {comparePlaces, type Plan, type PlanPlace} from "./planner";

export function baseline(plan:Plan,places:PlanPlace[]) {
  return Object.fromEntries(plan.ids.map(id=>[id,places.find(p=>p.id===id)?.monthly_budget_usd??null]));
}

export function monthlyPlan(places:PlanPlace[],plan:Plan,original:Record<string,number|null>,today=new Date()){
  const saved=plan.ids.map(id=>places.find(p=>p.id===id)).filter(p=>!!p);
  const shortlist=comparePlaces(saved,plan).rows.map(row=>{
    const was=original[row.place.id], now=row.place.monthly_budget_usd;
    return {...row,change:was && now ? now-was : null};
  });
  const all=comparePlaces(places,plan).rows;
  const pool=all.filter(r=>!plan.ids.includes(r.place.id) && r.balance!=null && r.balance>=0 && r.metric!=null)
    .sort((a,b)=>b.metric!-a.metric! || b.balance!-a.balance! || a.place.id.localeCompare(b.place.id));
  // Three monthly groups from the nine strongest alternatives, one from each tier.
  const top=pool.slice(0,9);
  const offset=(today.getUTCFullYear()*12+today.getUTCMonth())%3;
  const picks=top.filter((_,i)=>i%3===offset);
  for(const row of top)if(picks.length<3 && !picks.includes(row))picks.push(row);
  picks.sort((a,b)=>b.metric!-a.metric!);
  const other=comparePlaces(places,{...plan,season:plan.season==="jul"?"jan":"jul"}).rows;
  return {shortlist,picks:picks.map(r=>({...r,opposite:other.find(t=>t.place.id===r.place.id)?.temperature}))};
}
