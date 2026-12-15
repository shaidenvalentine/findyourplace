import type { Location } from "@/lib/scoring";

export function isExcluded(place: Pick<Location,"name"|"country">, excluded: ReadonlySet<string>) {
  return excluded.has(place.country) || excluded.has(place.name) ||
    (excluded.has("Bali") && place.country === "Indonesia" && ["Canggu","Ubud"].includes(place.name));
}

export function mergeExclusions(first?: string[], second?: string[]) {
  return Array.from(new Set([...(first ?? []), ...(second ?? [])])).slice(0, 10);
}
