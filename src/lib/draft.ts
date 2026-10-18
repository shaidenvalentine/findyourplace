"use client";

import { QUIZ } from "./quiz";
import type { OnboardingData } from "@/types/onboarding";

/** Cross-screen draft of the in-progress run (current city, quiz answers) before scoring. */
const KEY = "fyp:draft";

export function loadDraft(): OnboardingData {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "{}") as OnboardingData;
  } catch {
    return {};
  }
}

export function saveDraft(patch: Partial<OnboardingData>) {
  if (typeof window === "undefined") return;
  const next = { ...loadDraft(), ...patch };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function clearDraft() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

// ── Quiz progress ────────────────────────────────────────────────────────────
// The tap/swipe quiz answers, persisted so a refresh, notification, or app-switch
// on mobile never sends the user back to question 1 with an empty state.
const QUIZ_KEY = "fyp:quiz";

export type QuizProgress = { idx: number; answers: Record<string, string | string[]> };

export function loadQuizProgress(): QuizProgress | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(QUIZ_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || !Number.isInteger(p.idx) || p.idx < 0 || !p.answers || typeof p.answers !== "object" || Array.isArray(p.answers)) return null;
    const answers: QuizProgress["answers"] = {};
    for (const q of QUIZ) {
      const value: unknown = p.answers[q.key];
      const allowed = new Set(q.options.map(option => option.value));
      if (q.type === "single" && typeof value === "string" && allowed.has(value)) {
        answers[q.key] = value;
      } else if (q.type === "multi" && Array.isArray(value)) {
        const valid = [...new Set(value.filter((v): v is string => typeof v === "string" && allowed.has(v)))];
        // A stale nonempty answer is not an explicit "none" selection.
        if (value.length === 0 || valid.length > 0) answers[q.key] = q.max ? valid.slice(0, q.max) : valid;
      }
    }
    // Revisit the first discarded choice instead of silently finishing without it.
    const staleIndex = QUIZ.findIndex(q => p.answers[q.key] !== undefined && answers[q.key] === undefined);
    return { idx: Math.min(p.idx, QUIZ.length - 1, staleIndex < 0 ? p.idx : staleIndex), answers };
  } catch {
    return null;
  }
}

export function saveQuizProgress(progress: QuizProgress) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(QUIZ_KEY, JSON.stringify(progress));
  } catch {
    /* ignore */
  }
}

export function clearQuizProgress() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(QUIZ_KEY);
  } catch {
    /* ignore */
  }
}
