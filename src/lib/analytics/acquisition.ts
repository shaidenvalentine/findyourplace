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
  if (params.get("utm_source")?.toLowerCase() !== "instagram") return null;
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

export function acquisitionSource(): AcquisitionSource | null {
  if (typeof window === "undefined") return null;
  const current = classifyAcquisition(window.location.search);
  try {
    if (current) {
      sessionStorage.setItem(KEY, current);
      return current;
    }
    if (new URLSearchParams(window.location.search).has("utm_source")) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    const stored = sessionStorage.getItem(KEY);
    return safeSource(stored);
  } catch {
    return current;
  }
}
