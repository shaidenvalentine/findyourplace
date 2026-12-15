"use client";

import { useState } from "react";
import { X } from "lucide-react";

export function ExcludedPlaces({ value = [], onChange }: {
  value?: string[]; onChange: (names: string[]) => void;
}) {
  const [options, setOptions] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  async function load() {
    setFailed(false);
    try {
      const { placeNames } = await import("@/lib/match/exclusions");
      setOptions([...placeNames].sort((a,b) => a.localeCompare(b,"en")));
    } catch { setFailed(true); }
  }
  return (
    <div className="rounded-lg glass px-4 py-3 text-sm">
      <details onToggle={e => { if (e.currentTarget.open && !options.length) void load(); }}>
        <summary className="cursor-pointer py-1 font-medium">Exclude cities or countries (optional)</summary>
        <p className="my-2 text-muted-foreground">Choose up to 10 names to leave out of your ranking and travel plan. Check this list before continuing.</p>
        {failed ? <button type="button" onClick={load} className="underline">Retry loading places</button> :
          <select className="min-h-11 w-full rounded-lg border border-border bg-background px-2 text-base text-foreground"
            aria-label="Exclude a city or country" value="" disabled={!options.length || value.length >= 10}
            onChange={e => { if (e.target.value) onChange([...value, e.target.value]); }}>
            <option value="">{value.length >= 10 ? "10 selected" : options.length ? "Choose a place" : "Loading places…"}</option>
            {options.filter(n => !value.includes(n)).map(n => <option key={n} value={n}>{n}</option>)}
          </select>}
      </details>
      {value.length > 0 && <div className="mt-2 flex flex-wrap gap-2">
        {value.map(n => <button key={n} type="button" aria-label={"Remove exclusion for " + n}
          onClick={() => onChange(value.filter(v => v !== n))}
          className="inline-flex min-h-10 items-center gap-1 rounded-full border border-primary/40 px-3">
          {n}<X className="size-4" aria-hidden="true" />
        </button>)}
      </div>}
    </div>
  );
}
