"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CREATIVE_SLOTS, creativeLink } from "@/lib/analytics/acquisition";

export function CreativeLinks() {
  const [slot,setSlot] = useState(CREATIVE_SLOTS[0]);
  const [message,setMessage] = useState("");
  const link = creativeLink(slot);
  return <div className="flex flex-wrap items-center gap-2">
    <select aria-label="Organic creative" className="h-11 rounded-lg border border-white/20 bg-background px-3" value={slot}
      onChange={e => {setSlot(e.target.value);setMessage("");}}>
      {CREATIVE_SLOTS.map(key => <option key={key} value={key}>Organic · {key.toUpperCase()}</option>)}
    </select>
    <input aria-label="Tracked Instagram link" className="h-11 min-w-0 flex-1 rounded-lg border border-white/20 bg-background px-2 text-sm"
      value={link} onFocus={e => e.target.select()} readOnly />
    <Button variant="outline" onClick={async () => {
      try { await navigator.clipboard.writeText(link);setMessage("Copied"); }
      catch {setMessage("Select the link to copy it manually.");}
    }}>Copy link</Button>
    <span role="status" className="text-xs">{message}</span>
  </div>;
}
