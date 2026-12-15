"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { drawGlobe } from "./drawGlobe";
import styles from "./journey.module.css";

type JourneyProps = { ready: boolean; duration: number; onReveal: () => void };

export function MatchJourney({ ready, duration, onReveal }: JourneyProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState(0);
  const [count, setCount] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const points: [number, number][] = [];
    const context = canvas.current?.getContext("2d");
    const started = performance.now();
    let frame = 0;
    let last = -100;
    function paint(now: number) {
      if (!context || controller.signal.aborted) return;
      if (duration) frame = requestAnimationFrame(paint);
      if (duration && now - last < 32) return;
      last = now;
      drawGlobe(context, points, duration ? (now - started) / 1000 : 0);
    }
    paint(started);
    fetch("/api/globe", { signal: controller.signal })
      .then(res => res.ok ? res.json() : [])
      .then(coords => {
        if (!controller.signal.aborted && Array.isArray(coords)) {
          points.push(...coords);
          setCount(points.length);
          if (!duration) paint(started);
        }
      }).catch(() => {});
    const timers = [3000, 6200, 9400, 15000].map((delay, index) =>
      window.setTimeout(() => setStage(index + 1), delay));
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      timers.forEach(window.clearTimeout);
    };
  }, [duration]);

  const captions = [
    "Your answers set the priorities.",
    count ? `Your preferences are compared across ${count} places.` : "Each place is scored against your preferences.",
    "Your ranking shows where you fit and what you’d trade off.",
    ready ? "Your match is ready." : "Waiting for your results…",
    "This is taking longer than usual. Your answers are still here.",
  ];

  return (
    <main className={styles.stage}>
      <Logo />
      <canvas className={styles.globe} ref={canvas} width={880} height={880} aria-hidden="true" />
      <div role="status" aria-live="polite">
        <h1 className="text-3xl font-light tracking-tight sm:text-4xl">Finding your place</h1>
        <p key={stage} className={styles.caption}>{captions[stage]}</p>
      </div>
      {duration > 0 && <div className={styles.track} aria-hidden="true">
        <span style={{ animationDuration: duration + "ms" }} />
      </div>}
      <div className="h-12">
        {ready && <button className={styles.skip} onClick={onReveal}>
          See my results now <ArrowRight size={15} />
        </button>}
      </div>
    </main>
  );
}
