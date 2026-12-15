"use client";

import { useState } from "react";
import { shareCards } from "./shareCards";
import { Button } from "@/components/ui/button";
import { Share2, Check, Loader2 } from "lucide-react";

/**
 * Frictionless "share to story" — the growth loop. Uses the Web Share API with the
 * generated card image when available (mobile), and falls back to downloading the
 * card + copying the public quiz link on desktop.
 */
export function ShareToStory({ runId, variant }: { runId: string; variant: "teaser" | "reveal" }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const cardUrl = `/api/share/${runId}?format=story`;
  const text =
    variant === "reveal"
      ? "I found the place on Earth that actually fits me"
      : "I found out where I should actually be living";

  async function share() {
    setBusy(true);
    try {
      const res = await fetch(cardUrl);
      const blob = await res.blob();
      const file = new File([blob], "find-your-place.png", { type: "image/png" });

      await shareCards([file], text, true);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch {
      /* user cancelled or blocked */
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      onClick={share}
      disabled={busy}
      variant={variant === "reveal" ? "gradient" : "outline"}
      size="lg"
      className="w-full"
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" />
      ) : done ? (
        <Check className="size-4" />
      ) : (
        <Share2 className="size-4" />
      )}
      {done ? "Shared!" : variant === "reveal" ? "Share my place" : "Share to your story"}
    </Button>
  );
}
