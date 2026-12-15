import { expect, it } from "vitest";
import { creativeLink, CREATIVE_SLOTS, classifyAcquisition, safeSource } from "./acquisition";
import { creativeOverview } from "./creative";

it("keeps every founder post distinct from its paid version", () => {
  for(const id of CREATIVE_SLOTS) for(const medium of ["organic","paid"] as const) {
    const source = classifyAcquisition(new URL(creativeLink(id,medium)).search);
    expect(source).toBe("ig/"+medium+"/"+id);
    expect(safeSource(source)).toBe(source);
    expect(source!.length).toBeLessThanOrEqual(32);
  }
  expect(safeSource("ig/organic/someone@example.com")).toBeNull();
  expect(()=>creativeLink("c13")).toThrow();
});

const t="2026-10-12T10:00:00Z", later="2026-10-12T11:00:00Z";
const visit={source:"ig/organic/c01",session_id:"visitor",created_at:t,name:"landing_view"};
const start={...visit,name:"checkout_start",run_id:"r"};
const order={run_id:"r",unlocked_at:t,amount_cents:2900,first_displayed_at:later};

it("counts a single order once, only after checkout, with separate display evidence",()=>{
  const x=creativeOverview([visit,visit,start,start,{...start,name:"purchase"},{...start,run_id:"free"}],
    [order,order,{...order,run_id:"free",amount_cents:0},{...order,run_id:"missing",amount_cents:null}]);
  expect(x.creatives[0]).toMatchObject({visitors:1,checkouts:1,paid:1,displayed:1,grossCents:2900});
  expect(x.unattributed).toBe(0);
});
it("leaves missing or ambiguous sources unassigned and ignores beacons and later touches",()=>{
  for(const events of [[],[{...start,name:"purchase"}],[{...start,created_at:later}],[start,{...start,source:"ig/paid/c01"}]]) {
    const x=creativeOverview(events,[order]);
    expect(x.unattributed).toBe(1);
    expect(x.creatives.every(row=>row.paid===0)).toBe(true);
  }
});
it("counts only the most recent vote per browser",()=>{
  const x=creativeOverview([{...visit,name:"membership_no",created_at:later},{...visit,name:"membership_yes"}],[]);
  expect(x.planner).toMatchObject({yes:0,no:1});
  expect(x.creatives[0].paid).toBe(0);
});
