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
