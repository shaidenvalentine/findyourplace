/** Only public campaign labels are kept; never retain raw URLs or query values. */
export const CREATIVE_SLOTS = Array.from({length: 12}, (_,i) => "c" + String(i+1).padStart(2,"0"));
export function creativeLink(slot: string, medium: "organic" | "paid" = "organic") {
  if (!CREATIVE_SLOTS.includes(slot)) throw new Error("Unknown creative");
  return "https://www.findyourplace.app/?utm_source=instagram&utm_medium=" + medium + "_social&utm_campaign=fyp_web&utm_content=" + slot;
}
export function isCreative(source: unknown): source is `ig/${"organic" | "paid"}/${string}` {
  return typeof source === "string" && /^ig\/(organic|paid)\/c(0[1-9]|1[0-2])$/.test(source);
}
export type AcquisitionSource = `ig/${"organic" | "paid"}/${string}` | "instagram" | "instagram/story" | "instagram/carousel" | "instagram/story/first100_1";
const KEY = "fyp_acquisition_source";
const SOURCES: AcquisitionSource[] = ["instagram", "instagram/story", "instagram/carousel", "instagram/story/first100_1"];

export function classifyAcquisition(search: string): AcquisitionSource | null {
  const params = new URLSearchParams(search);
  const source = params.get("utm_source")?.toLowerCase();
  if (source !== "instagram" && source !== "ig") return null;
  const content = params.get("utm_content")?.toLowerCase() ?? "";
  if (params.get("utm_campaign") === "fyp_web" && CREATIVE_SLOTS.includes(content)) {
    const medium = params.get("utm_medium");
    if (medium === "organic_social") return `ig/organic/${content}`;
    if (medium === "paid_social") return `ig/paid/${content}`;
  }
  if (params.get("utm_campaign") === "first100" && content === "story_1") return "instagram/story/first100_1";
  if (/^story(?:_\d+)?$/.test(content)) return "instagram/story";
  if (/^carousel(?:_\d+)?$/.test(content)) return "instagram/carousel";
  return "instagram";
}

export function safeSource(value: unknown): AcquisitionSource | null {
  if (isCreative(value)) return value;
  return SOURCES.find(source => source === value) ?? null;
}

// A quick tap can open /start before the homepage effect runs. Recover only
// an explicit tag on our own homepage, once, before consulting tab storage.
let checkedEntry = false;
function entrySearch() {
  const { search, origin, pathname } = window.location;
  if (checkedEntry) return search;
  checkedEntry = true;
  if (pathname !== "/start" || new URLSearchParams(search).has("utm_source")) return search;
  try {
    const navigation = window.performance?.getEntriesByType?.("navigation")[0];
    for (const raw of [navigation?.name, document.referrer]) {
      if (!raw) continue;
      const url = new URL(raw);
      if (url.origin === origin && url.pathname === "/" && url.searchParams.has("utm_source")) {
        return url.search;
      }
    }
  } catch {
    // Referrer or navigation timing may be unavailable.
  }
  return search;
}

export function acquisitionSource(): AcquisitionSource | null {
  if (typeof window === "undefined") return null;
  const search = entrySearch();
  const current = classifyAcquisition(search);
  try {
    if (current) {
      sessionStorage.setItem(KEY, current);
      return current;
    }
    if (new URLSearchParams(search).has("utm_source")) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    const stored = sessionStorage.getItem(KEY);
    return safeSource(stored);
  } catch {
    return current;
  }
}
