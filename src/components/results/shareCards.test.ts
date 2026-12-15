import { afterEach, expect, it, vi } from "vitest";
import { shareCards, shareSlide } from "./shareCards";

afterEach(() => vi.unstubAllGlobals());

it.each(["files", "link", "download"])("shares only a public quiz URL via %s", async mode => {
  const share = vi.fn();
  const writeText = vi.fn().mockResolvedValue(undefined);
  const click = vi.fn();
  vi.stubGlobal("window", { location: new URL("https://example.org/results/private-id?secret=1") });
  vi.stubGlobal("document", { createElement: () => ({ click }) });
  vi.stubGlobal("navigator", {
    share: mode === "download" ? undefined : share,
    canShare: () => mode === "files",
    clipboard: { writeText },
  });
  const files = [new File(["card"], "place.png", { type: "image/png" })];
  await shareCards(files, "My match", true);
  const url = "https://example.org/start";
  if (mode === "download") {
    expect(click).toHaveBeenCalledOnce();
    expect(writeText).toHaveBeenCalledWith(url);
  } else {
    expect(share).toHaveBeenCalledWith(mode === "files"
      ? { files, text: "My match", url }
      : { title: "Find Your Place", text: "My match", url });
  }
});

const story = new File(["sample"], "story.png", { type: "image/png" });

it("hands the selected image to the native sheet synchronously without any link or caption", async () => {
  const share = vi.fn();
  const canShare = vi.fn().mockReturnValue(true);
  vi.stubGlobal("navigator", { share, canShare });
  const result = shareSlide(story);
  expect(canShare).toHaveBeenCalledWith({ files: [story] });
  expect(share).toHaveBeenCalledExactlyOnceWith({ files: [story] });
  expect(await result).toBe("handed-off");
});

it("offers saving when files are unsupported or blocked", async () => {
  const share = vi.fn().mockRejectedValue(new DOMException("denied", "NotAllowedError"));
  vi.stubGlobal("navigator", { share, canShare: () => false });
  expect(await shareSlide(story)).toBe("save");
  expect(share).not.toHaveBeenCalled();
  vi.stubGlobal("navigator", { share, canShare: () => true });
  expect(await shareSlide(story)).toBe("save");
});

it("does not initiate a download when the user cancels", async () => {
  vi.stubGlobal("navigator", { share: vi.fn().mockRejectedValue(new DOMException("cancel", "AbortError")), canShare: () => true });
  expect(await shareSlide(story)).toBe("cancelled");
});
