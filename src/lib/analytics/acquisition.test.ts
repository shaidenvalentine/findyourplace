import { expect, it, vi } from "vitest";
import { acquisitionSource, classifyAcquisition } from "./acquisition";

it("distinguishes the founder's two launch placements", () => {
  expect(classifyAcquisition("?utm_source=instagram&utm_content=story")).toBe("instagram/story");
  expect(classifyAcquisition("?utm_source=instagram&utm_content=carousel")).toBe("instagram/carousel");
  expect(classifyAcquisition("?utm_source=instagram&utm_content=story_3")).toBe("instagram/story");
});
it("does not store arbitrary content or query data", () => {
  expect(classifyAcquisition("?utm_source=instagram&utm_content=person%40example.com")).toBe("instagram");
  expect(classifyAcquisition("?utm_source=person%40example.com")).toBeNull();
  expect(classifyAcquisition("")).toBeNull();
});

it("keeps the first sale Story separate without copying arbitrary labels", () => {
  const link = "?utm_source=instagram&utm_medium=social&utm_campaign=first100&utm_content=story_1";
  expect(classifyAcquisition(link)).toBe("instagram/story/first100_1");
  expect(classifyAcquisition(link.replace("first100","other"))).toBe("instagram/story");
  expect(classifyAcquisition(link.replace("story_1","story_11"))).toBe("instagram/story");
  expect(classifyAcquisition(link.replace("instagram","other"))).toBeNull();
});

it("carries a Story through the quiz and clears it on a different tagged visit", () => {
  const location = { search: "?utm_source=instagram&utm_campaign=first100&utm_content=story_1" };
  const values = new Map<string,string>();
  vi.stubGlobal("window", { location });
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key,value),
    removeItem: (key: string) => values.delete(key),
  });
  try {
    expect(acquisitionSource()).toBe("instagram/story/first100_1");
    location.search = "";
    expect(acquisitionSource()).toBe("instagram/story/first100_1");
    location.search = "?utm_source=youtube";
    expect(acquisitionSource()).toBeNull();
    location.search = "";
    expect(acquisitionSource()).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("recognizes Instagram's bio link without assigning it to a specific Reel or retaining click IDs", () => {
  expect(classifyAcquisition("?utm_source=ig&utm_medium=social&utm_content=link_in_bio&fbclid=test")).toBe("instagram");
  expect(classifyAcquisition("?utm_source=IG&utm_content=link_in_bio")).toBe("instagram");
  expect(classifyAcquisition("?utm_source=ig_other&utm_content=link_in_bio")).toBeNull();
  expect(classifyAcquisition("?utm_source=ig&utm_content=c01")).toBe("instagram");
});

it.each([
  ["https://www.findyourplace.app/?utm_source=ig&fbclid=discard", "", "instagram"],
  ["https://www.findyourplace.app/?utm_source=instagram&utm_campaign=first100&utm_content=story_1", "", "instagram/story/first100_1"],
  ["https://example.com/?utm_source=ig", "", null],
  ["https://www.findyourplace.app/login?utm_source=ig", "", null],
  ["https://www.findyourplace.app/?utm_source=ig", "?utm_source=other", null],
])("handles a fast start from %s with destination tags %s", async (referrer, search, expected) => {
  vi.resetModules();
  const { acquisitionSource: read } = await import("./acquisition");
  const location = { origin: "https://www.findyourplace.app", pathname: "/start", search };
  vi.stubGlobal("window", { location });
  vi.stubGlobal("document", { referrer });
  let stored: string | null = null;
  vi.stubGlobal("sessionStorage", {
    getItem: () => stored,
    setItem: (_: string, value: string) => { stored = value; },
    removeItem: () => { stored = null; },
  });
  try {
    expect(read()).toBe(expected);
    expect(stored).toBe(expected);
    location.search = "?utm_source=other";
    expect(read()).toBeNull();
    location.search = "";
    expect(read()).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});
