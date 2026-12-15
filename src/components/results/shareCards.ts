// Keep the call to share in the tap handler's activation window. Image-only
// payloads let the OS offer photo destinations and omit private result URLs.
export async function shareSlide(file: File) {
  const payload = { files: [file] };
  try {
    if (!navigator.share || !navigator.canShare?.(payload)) return "save";
    await navigator.share(payload);
    return "handed-off";
  } catch (error) {
    return error instanceof Error && error.name === "AbortError" ? "cancelled" : "save";
  }
}

export async function shareCards(files: File[], text: string, allowLinkOnly = false) {
  const url = new URL("/start", window.location.origin).href;
  const payload = { files, text, url };
  if (navigator.share && navigator.canShare?.(payload)) {
    await navigator.share(payload);
    return;
  }
  if (navigator.share && allowLinkOnly) {
    await navigator.share({ title: "Find Your Place", text, url });
    return;
  }
  for (const file of files) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(a.href);
    if (files.length > 1) await new Promise(resolve => setTimeout(resolve, 150));
  }
  await navigator.clipboard?.writeText(url).catch(() => undefined);
}
