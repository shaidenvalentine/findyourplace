import type { Location } from "@/lib/scoring";

export type PlanPlace = Pick<Location, "id" | "name" | "country" | "latitude" | "avg_temp_summer" |
  "avg_temp_winter" | "monthly_budget_usd" | "walkability_score" | "beach_access_score" |
  "mountain_access_score" | "image_url">;

export const seasons = { jan: "Dec – Feb", jul: "Jun – Aug" };
export const priorities = { walkability_score: "Walkability", beach_access_score: "Beach access", mountain_access_score: "Mountain access" };
export type Plan = {
  ids: string[];
  season: keyof typeof seasons;
  priority: keyof typeof priorities;
  ceiling: number;
};
export const PLAN_KEY = "fyp_planner_v1";
export const defaultPlan: Plan = {
  ids: ["lisbon-portugal", "bali-indonesia", "cape-town-south-africa"],
  season: "jan", priority: "walkability_score", ceiling: 2500,
};

// Copy only the public comparison fields into a client planner.
export function toPlanPlace(p: Location): PlanPlace {
  const {id,name,country,latitude,avg_temp_summer,avg_temp_winter,monthly_budget_usd,
    walkability_score,beach_access_score,mountain_access_score,image_url} = p;
  return {id,name,country,latitude,avg_temp_summer,avg_temp_winter,monthly_budget_usd,
    walkability_score,beach_access_score,mountain_access_score,image_url};
}

export function parsePlan(value: unknown, ids: Set<string>): Plan | null {
  if (!value || typeof value !== "object") return null;
  const p = value as Plan;
  if (!Array.isArray(p.ids) || p.ids.length !== 3 || new Set(p.ids).size !== 3 ||
    !p.ids.every(i => typeof i === "string" && ids.has(i)) ||
    typeof p.season !== "string" || !Object.hasOwn(seasons, p.season) ||
    typeof p.priority !== "string" || !Object.hasOwn(priorities, p.priority) ||
    !Number.isInteger(p.ceiling) || p.ceiling < 500 || p.ceiling > 10000) return null;
  return {ids:p.ids,season:p.season,priority:p.priority,ceiling:p.ceiling};
}

export function comparePlaces(places: PlanPlace[], plan: Plan) {
  const rows = places.map(place => {
    const summer = (plan.season === "jul") === ((place.latitude ?? 0) >= 0);
    const temperature = place.latitude == null ? null : summer ? place.avg_temp_summer : place.avg_temp_winter;
    const cost = place.monthly_budget_usd;
    const balance = cost == null || cost <= 0 ? null : plan.ceiling - cost;
    return {place, temperature, balance, metric:place[plan.priority]};
  });
  const affordable = rows.filter(row => row.balance != null && row.balance >= 0);
  const eligible = affordable.filter(row => row.metric != null);
  const max = Math.max(...eligible.map(row => row.metric!));
  const leaders = eligible.filter(row => row.metric === max).map(row => row.place.name);
  return { rows, leaders, withinBudget: affordable.length };
}
