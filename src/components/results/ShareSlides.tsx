"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Expand, Loader2, RotateCw, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shareSlide } from "./shareCards";

type ImageAsset = { file: File; url: string };

function Story({ src, label, id }: { src: string; label: string; id: string }) {
  const [asset, setAsset] = useState<ImageAsset | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const preview = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    let disposed = false;
    let url: string | undefined;
    async function load() {
      try {
        const res = await fetch(src, { signal: controller.signal, cache: "no-store" });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (disposed) return;
        if (!blob.size || blob.type !== "image/png") throw new Error();
        const file = new File([blob], `find-your-place-${id}.png`, { type: blob.type });
        url = URL.createObjectURL(file);
        const image = new Image();
        image.src = url;
        await image.decode();
        if (image.naturalWidth !== 1080 || image.naturalHeight !== 1920) throw new Error();
        if (!disposed) setAsset({ file, url });
      } catch {
        if (!disposed) setFailed(true);
      } finally {
        clearTimeout(timeout);
      }
    }
    void load();
    return () => {
      disposed = true;
      clearTimeout(timeout);
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, id, attempt]);

  async function share() {
    if (!asset || busy) return;
    setBusy(true);
    const outcome = await shareSlide(asset.file);
    setBusy(false);
    if (outcome === "save") {
      setSaving(true);
      if (!preview.current?.open) preview.current?.showModal();
    }
  }

  const actions = asset && (
    <div className="flex items-center gap-1.5">
      {!saving && (
        <Button type="button" variant="gradient" className="flex-1 px-2" onClick={share} disabled={busy} aria-label={`Share ${label}`}>
          {busy ? <Loader2 className="animate-spin" /> : <Share2 />} Share
        </Button>
      )}
      <Button asChild variant={saving ? "gradient" : "outline"} size={saving ? "md" : "icon"} className={saving ? "flex-1" : ""}>
        <a href={asset.url} download={asset.file.name} aria-label={`Save ${label}`} title="Save image">
          <Download />{saving && "Save image"}
        </a>
      </Button>
    </div>
  );

  return (
    <li className="w-[min(78%,51svh)] max-w-[280px] shrink-0 snap-center space-y-3 sm:w-auto sm:flex-1">
      {asset ? (
        <>
          <button type="button" onClick={() => preview.current?.showModal()} aria-label={`Preview ${label}`}
            className="group relative block w-full cursor-zoom-in overflow-hidden rounded-2xl border border-white/20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="aspect-[9/16] w-full" src={asset.url} alt={label} />
            <span className="absolute right-2 top-2 rounded-full bg-black/50 p-2 text-white backdrop-blur-sm group-hover:bg-black/75"><Expand className="size-4" /></span>
          </button>
          {actions}
          <dialog ref={preview} aria-label={label} onClose={() => setSaving(false)}
            className="fixed inset-0 m-auto max-h-[96dvh] w-[min(94vw,46dvh)] overflow-auto rounded-3xl border border-white/15 bg-background p-3 text-foreground backdrop:bg-black/80 backdrop:backdrop-blur-sm">
            <div className="relative mb-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="mx-auto max-h-[66dvh] w-auto rounded-xl" src={asset.url} alt={label} />
              <Button type="button" size="icon" variant="outline" className="absolute right-1 top-1 bg-black/65 text-white" onClick={() => preview.current?.close()} aria-label="Close preview"><X /></Button>
            </div>
            {saving && <p role="status" className="mb-3 text-center text-sm">Save the image or press and hold it to add it to Photos. Then open Instagram Stories and choose the image.</p>}
            {actions}
          </dialog>
        </>
      ) : (
        <div className="grid aspect-[9/16] place-content-center gap-3 rounded-2xl border border-border bg-black/20 p-2 text-center text-sm" role="status">
          {failed ? <>
            <span>Couldn’t load {label}.</span>
            <Button type="button" variant="outline" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}><RotateCw /> Retry</Button>
          </> : <><Loader2 className="mx-auto animate-spin" />Preparing {label}…</>}
        </div>
      )}
    </li>
  );
}

export function ShareSlides({ runId, variant }: { runId: string; variant: "teaser" | "reveal" }) {
  const section = useRef<HTMLElement>(null);
  const [nearby, setNearby] = useState(false);
  useEffect(() => {
    if (!section.current || !("IntersectionObserver" in window)) {
      setNearby(true);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setNearby(true);
        observer.disconnect();
      }
    }, { rootMargin: "900px" });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);

  const slides = [
    ["dna", "your place DNA"],
    ["place", variant === "reveal" ? "your top match" : "your mystery match"],
    ...(variant === "reveal" ? [["cta", "the quiz invitation"]] : []),
  ];
  return (
    <section ref={section} aria-label="Story gallery" className="glass min-h-96 rounded-3xl p-4 sm:p-6">
      <h2 className="text-2xl font-medium tracking-tight">Your story cards</h2>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">Tap a card to preview. Choose Share for Instagram Stories if available, or save the image.</p>
      {nearby && <ul className="flex snap-x snap-mandatory justify-start gap-3 overflow-x-auto p-1 pb-3 sm:justify-center sm:gap-4">
        {slides.map(([id, label]) => (
          <Story key={`${runId}-${variant}-${id}`} id={id} label={label}
            src={`/api/share/${encodeURIComponent(runId)}?slide=${id}&view=${variant}`} />
        ))}
      </ul>}
    </section>
  );
}
