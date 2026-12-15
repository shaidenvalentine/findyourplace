import { LOCATIONS } from "@/data/locations";

export const placeNames = new Set(LOCATIONS.flatMap(place => [place.name, place.country]));
const key = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
  .replace(/^the /,"").replace(/\s+/g," ");
const canonical = new Map([...placeNames].map(name => [key(name), name]));
for (const [alias, name] of Object.entries({
  us: "United States", usa: "United States", uk: "United Kingdom", britain: "United Kingdom",
  "united arab emirates": "UAE", "new york": "New York City", nyc: "New York City",
  "viet nam": "Vietnam", "bali island": "Bali",
})) canonical.set(alias, name);

// Require an explicit negative statement and a complete catalog name. Do not
// infer exclusions from places visited, conditional clauses or a past address.
export function explicitExclusions(text: string): string[] {
  const found = new Set<string>();
  const clauses = text.replace(/[’‘]/g,"'").replace(/\bU\.S\.A\./gi,"USA")
    .replace(/\bU\.S\./gi,"US").replace(/\bU\.K\./gi,"UK")
    .replace(/\banywhere but\b/gi,"anywhere except").split(/[.!?;\n]|\bbut\b|,\s*(?=(?:i |we |avoid |exclude |no ))/i);
  for (const line of clauses) {
    const match = key(line).match(/^(?:(?:i|we) )?(?:(?:(?:want|need) to |must |please )?(?:avoid|exclude|skip|rule out)\b:?|(?:don't|do not|wouldn't|would never|never|cannot|can't) (?:want (?:to )?)?(?:(?:live|move|relocate|stay|be) (?:in|to) )?|(?:no|anywhere except|not in|avoid these places):? )\s*(.+)$/);
    if (!match) continue;
    const names = match[1].replace(/\s+please$/,"");
    const parts = canonical.has(key(names)) ? [names] : names.split(/,\s*(?:(?:and|or) )?| (?:and|or) /);
    for (const part of parts) {
      const name = canonical.get(key(part));
      if (name) found.add(name);
    }
  }
  return [...found].slice(0,10);
}
