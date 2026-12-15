"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { OptionButton } from "@/components/entry/OptionButton";
import { QUIZ } from "@/lib/quiz";
import { loadDraft, loadQuizProgress, saveQuizProgress } from "@/lib/draft";
import { useScoreSubmit } from "@/lib/useScoreSubmit";
import { MatchJourney } from "@/components/entry/MatchJourney";
import { trackStep } from "@/lib/analytics";
import type { OnboardingData } from "@/types/onboarding";
import { ArrowLeft, ArrowRight, Loader2, Sparkles } from "lucide-react";

export default function QuizPage() {
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const { submit, submitting, error, transition } = useScoreSubmit();
  const hydrated = useRef(false);

  // Rehydrate in-progress answers so a refresh / app-switch never wipes the quiz. We sync
  // from sessionStorage AFTER mount (not via a lazy initializer) on purpose: the server
  // has no sessionStorage, so reading it during render would cause a hydration mismatch.
  useEffect(() => {
    const saved = loadQuizProgress();
    if (saved) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAnswers(saved.answers);
      setIdx(Math.min(saved.idx, QUIZ.length - 1));
    }
    hydrated.current = true;
  }, []);

  // Persist on every change (but not before the initial rehydrate has run). Also skip the
  // empty initial state so the first post-hydrate commit can't transiently overwrite saved
  // progress with {idx:0, answers:{}} before the restored values are applied.
  useEffect(() => {
    if (!hydrated.current) return;
    if (idx === 0 && Object.keys(answers).length === 0) return;
    saveQuizProgress({ idx, answers });
  }, [idx, answers]);

  const q = QUIZ[idx];

  // Per-question drop-off: log reaching each step once it's shown (after rehydrate, so a
  // restored quiz doesn't re-log every step the user already passed on this device).
  useEffect(() => {
    if (!hydrated.current) return;
    trackStep(idx, QUIZ[idx].key as string);
  }, [idx]);

  const current = answers[q.key as string];
  const isMulti = q.type === "multi";
  const selectedArr = Array.isArray(current) ? current : current ? [current] : [];
  const canAdvance = isMulti ? Array.isArray(current) : Boolean(current);
  const progress = ((idx + (canAdvance ? 1 : 0)) / QUIZ.length) * 100;
  // Mid-quiz dopamine: the reactive line for the currently picked single-select option.
  const insight = !isMulti && typeof current === "string" ? q.options.find((o) => o.value === current)?.insight : undefined;

  function select(value: string) {
    let nextAnswers;
    if (!isMulti) nextAnswers = { ...answers, [q.key]: value };
    else {
      const arr = Array.isArray(answers[q.key]) ? [...(answers[q.key] as string[])] : [];
      const has = arr.includes(value);
      let next = has ? arr.filter((v) => v !== value) : [...arr, value];
      if (q.max && next.length > q.max) next = next.slice(next.length - q.max);
      nextAnswers = { ...answers, [q.key]: next };
    }
    // Persist before returning from the tap, even if the visitor immediately
    // leaves the page before React's effect has a chance to run.
    saveQuizProgress({ idx, answers: nextAnswers });
    setAnswers(nextAnswers);
  }

  function goToQuestion(nextIdx: number) {
    saveQuizProgress({ idx: nextIdx, answers });
    setIdx(nextIdx);
  }

  function next() {
    if (idx < QUIZ.length - 1) {
      goToQuestion(idx + 1);
    } else {
      finish();
    }
  }

  function finish() {
    const draft = loadDraft();
    const inputs: OnboardingData = { ...draft };
    for (const question of QUIZ) {
      const v = answers[question.key as string];
      if (v === undefined) continue;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (inputs as any)[question.key] = v;
    }
    // Saved answers remain available for retries and Back from results.
    submit(inputs, "quiz");
  }

  if (submitting) return <MatchJourney {...transition} />;

  return (
    <main className="world-view world-alpine flex min-h-dvh flex-col">
      <header className="mx-auto flex h-14 w-full max-w-xl items-center gap-3 px-4">
        <Link href="/" aria-label="Find Your Place — home">
          <Logo withWordmark={false} />
        </Link>
        <Progress value={progress} className="flex-1" label={`Question ${idx + 1} of ${QUIZ.length}`} />
        <span className="text-xs tabular-nums text-muted-foreground">
          {idx + 1}/{QUIZ.length}
        </span>
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pb-28 pt-4">
        <div key={idx} className="animate-fade-up">
          <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{q.title}</h1>
          {q.subtitle && <p className="mt-2 text-sm text-muted-foreground">{q.subtitle}</p>}

          <div className="mt-6 flex flex-col gap-3">
            {q.options.map((opt) => (
              <OptionButton
                key={opt.value}
                label={opt.label}
                hint={opt.hint}
                selected={selectedArr.includes(opt.value)}
                onClick={() => select(opt.value)}
              />
            ))}
            {isMulti && (
              <OptionButton
                label="None of these"
                selected={Array.isArray(current) && current.length === 0}
                onClick={() => {
                  const nextAnswers = { ...answers, [q.key]: [] };
                  saveQuizProgress({ idx, answers: nextAnswers });
                  setAnswers(nextAnswers);
                }}
              />
            )}
          </div>

          {insight && (
            <p className="animate-fade-up mt-4 flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 text-sm text-foreground">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
              {insight}
            </p>
          )}
        </div>
      </div>

      {/* Sticky footer nav */}
      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/85 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex w-full max-w-xl items-center gap-3 px-4 py-3">
          <Button
            variant="ghost"
            size="icon"
            disabled={idx === 0 || submitting}
            onClick={() => goToQuestion(Math.max(0, idx - 1))}
            aria-label="Back"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <Button
            className="flex-1"
            variant="gradient"
            size="lg"
            disabled={!canAdvance || submitting}
            onClick={next}
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Scoring your matches…
              </>
            ) : idx === QUIZ.length - 1 ? (
              <>Reveal my matches <ArrowRight className="size-4" /></>
            ) : (
              <>Next <ArrowRight className="size-4" /></>
            )}
          </Button>
        </div>
        {error && <p className="px-4 pb-3 text-center text-sm text-destructive">{error}</p>}
      </div>
    </main>
  );
}
