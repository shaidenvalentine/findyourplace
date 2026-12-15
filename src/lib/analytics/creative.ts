import { isCreative } from "./acquisition";

type Event = {
  name: string;
  source?: string | null;
  session_id: string | null;
  run_id?: string | null;
  created_at: string;
};
type Order = { run_id: string; amount_cents: number | null; unlocked_at: string; first_displayed_at?: string | null };
type Row = {
  source: string; visitors: number; completions: number; checkouts: number; paid: number; displayed: number; grossCents: number;
};

// A view is a distinct browser per creative. Match money only by run ID,
// never by a browser purchase event or by guessing from a subsequent visit.
export function creativeOverview(events: Event[], ledger: Order[]) {
  const groups = new Map<string, {visits:Set<string>; completed:Set<string>; checkout:Set<string>; paid:number; displayed:number; cents:number}>();
  const attempts = new Map<string,Event[]>();
  const engagement = new Map<string,Set<string>>();
  const votes = new Map<string,Event>();
  for (const event of events) {
    const {name,source,session_id:sid,run_id:run} = event;
    if (!sid) continue;
    if (!engagement.has(name)) engagement.set(name,new Set());
    engagement.get(name)!.add(sid);
    if (name === "membership_yes" || name === "membership_no") {
      const prev = votes.get(sid);
      if (!prev || prev.created_at < event.created_at) votes.set(sid, event);
    }
    if (name === "checkout_start" && run) {
      const list = attempts.get(run) ?? [];
      list.push(event);
      attempts.set(run,list);
    }
    if (!isCreative(source)) continue;
    if (!groups.has(source)) groups.set(source,{visits:new Set(),completed:new Set(),checkout:new Set(),paid:0,displayed:0,cents:0});
    const row = groups.get(source)!;
    if (name === "landing_view") row.visits.add(sid);
    if (name === "quiz_complete") row.completed.add(sid);
    if (name === "checkout_start") row.checkout.add(sid);
  }

  const orders = new Set<string>();
  let unattributed = 0;
  for (const order of ledger) {
    if (!order.amount_cents || order.amount_cents < 0 || orders.has(order.run_id)) continue;
    orders.add(order.run_id);
    const sources = new Set((attempts.get(order.run_id) ?? [])
      .filter(event => Date.parse(event.created_at) <= Date.parse(order.unlocked_at))
      .map(event => event.source));
    const [source] = sources;
    if (sources.size !== 1 || !isCreative(source)) { unattributed++; continue; }
    const group = groups.get(source)!;
    group.paid++;
    if (order.first_displayed_at) group.displayed++;
    group.cents += order.amount_cents;
  }
  const creatives: Row[] = [...groups].map(([source,r]) => ({
    source,visitors:r.visits.size,completions:r.completed.size,checkouts:r.checkout.size,paid:r.paid,displayed:r.displayed,grossCents:r.cents,
  })).sort((a,b) => a.source.localeCompare(b.source));
  const count = (name:string) => engagement.get(name)?.size ?? 0;
  const yes = [...votes.values()].filter(e => e.name === "membership_yes").length;
  return {creatives,unattributed,planner:{
    edits:count("planner_edit"),saves:count("planner_save"),restores:count("planner_restore"),
    views:count("membership_view"),yes,no:votes.size-yes,
  }};
}
