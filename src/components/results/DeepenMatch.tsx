"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { OptionButton } from "@/components/entry/OptionButton";
import { DEEP_QUIZ, type QuizQuestion } from "@/lib/quiz";
import { saveRunLocal, type FreeRun } from "@/lib/run";
import type { OnboardingData } from "@/types/onboarding";
import { Sparkles, ArrowRight, Loader2, Check, Gauge } from "lucide-react";

function hasVal(inputs: OnboardingData, key: keyof OnboardingData): boolean {
  const v = inputs[key];
  if (v === undefined || v === null) return false;
  // An explicit empty selection means none apply; undefined means unanswered.
  if (Array.isArray(v)) return true;
  if (typeof v === "string") return v.trim() !== "";
  return true;
}

/** Additional preferences improve the input profile; completion is not accuracy. */
export function DeepenMatch({ free, onRefined }: { free: FreeRun; onRefined: (updated: FreeRun) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [queue, setQueue] = useState<QuizQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [pending, setPending] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const remaining = DEEP_QUIZ.filter((q) => !hasVal(free.inputs, q.key));
  const answered = DEEP_QUIZ.length - remaining.length;
  const completion = Math.round(100 * answered / DEEP_QUIZ.length);
  const done = remaining.length === 0;

  function start() {
    setQueue(DEEP_QUIZ.filter((q) => !hasVal(free.inputs, q.key)));
    setIdx(0);
    setPending([]);
    setExpanded(true);
  }

  async function commit(q: QuizQuestion, value: string | string[]) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Send cached inputs so any server instance can rebuild the run — no silent 404s.
        body: JSON.stringify({ runId: free.runId, inputs: free.inputs, additionalInputs: { [q.key]: value } }),
      });
      if (res.status === 422) {
        const data: unknown = await res.json();
        const message = data && typeof data === "object" && "error" in data && typeof data.error === "string"
          ? data.error : "Check your preferences and try again.";
        setErr(message);
        return; // Preserve the current answer and result until validation succeeds.
      }
      if (!res.ok) throw new Error("refine failed");
      const { free: updated } = (await res.json()) as { free: FreeRun };
      saveRunLocal(updated);
      onRefined(updated);
      // Advance only on success, so a dropped answer isn't silently lost.
      setPending([]);
      if (idx + 1 >= queue.length) setExpanded(false);
      else setIdx((i) => i + 1);
    } catch {
      setErr("That didn't go through \u2014 tap your answer again."); // keep the question up so the user can retry the tap
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-success/30 bg-card p-5 text-center">
        <div className="mx-auto mb-2 flex w-fit items-center gap-2 rounded-full bg-success/15 px-3 py-1 text-sm font-semibold text-success">
          <Check className="size-4" /> Additional preferences complete
        </div>
        <p className="text-sm text-muted-foreground">
          Your recommendations use these answers. Fit scores are estimates, not a guarantee you will enjoy a place.
        </p>
      </div>
    );
  }

  const q = queue[idx];

  return (
    <div className="rounded-2xl border border-primary/30 bg-card p-5">
      {/* Question completion, not a probability of match accuracy */}
      <div className="mb-3 flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Gauge className="size-4 text-primary" /> Additional preferences
        </span>
        <span className="flex items-center gap-2 text-sm font-bold tabular-nums">
          {answered} / {DEEP_QUIZ.length}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-[linear-gradient(90deg,hsl(var(--secondary)),hsl(var(--primary)))] transition-[width] duration-700 ease-out"
          style={{ width: `${completion}%` }}
        />
      </div>

      {!expanded ? (
        <>
          <p className="mt-3 text-sm text-muted-foreground">
            Answer {remaining.length} more {remaining.length === 1 ? "question" : "questions"} to
            add detail to your preferences. This measures profile completion, not matching accuracy.
          </p>
          <Button className="mt-3 w-full" variant="gradient" size="lg" onClick={start}>
            <Sparkles className="size-4" /> Sharpen my match
          </Button>
        </>
      ) : (
        <div className="mt-4">
          <p className="text-xs text-muted-foreground">
            Question {idx + 1} of {queue.length}
          </p>
          <h3 className="mt-1 text-lg font-bold tracking-tight">{q.title}</h3>
          {q.subtitle && <p className="mt-1 text-sm text-muted-foreground">{q.subtitle}</p>}
          <div className="mt-3 flex flex-col gap-2">
            {q.options.map((opt) => {
              const selected = pending.includes(opt.value);
              return (
                <OptionButton
                  key={opt.value}
                  label={opt.label}
                  hint={opt.hint}
                  selected={selected}
                  onClick={() => {
                    if (busy) return;
                    if (q.type === "single") {
                      commit(q, opt.value);
                    } else {
                      setPending((prev) =>
                        prev.includes(opt.value) ? prev.filter((v) => v !== opt.value) : [...prev, opt.value]
                      );
                    }
                  }}
                />
              );
            })}
            {q.type === "multi" && (
              <Button variant="outline" disabled={busy} onClick={() => commit(q, [])}>
                None of these
              </Button>
            )}
          </div>
          {q.type === "multi" && (
            <Button
              className="mt-3 w-full"
              variant="gradient"
              disabled={busy || pending.length === 0}
              onClick={() => commit(q, pending)}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
              Next
            </Button>
          )}
          {busy && q.type === "single" && (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              <Loader2 className="mr-1 inline size-3 animate-spin" /> sharpening…
            </p>
          )}
          {err && (
            <p role="alert" className="mt-2 text-center text-xs text-destructive">
              {err}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
