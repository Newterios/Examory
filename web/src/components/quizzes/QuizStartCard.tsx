"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/lib/auth/context";
import { QuizApiError, startAttempt } from "@/lib/quizzes/api";
import { formatAlmatyDateTime, formatDuration } from "@/lib/quizzes/format";
import type { StudentQuiz } from "@/lib/quizzes/types";

interface QuizStartCardProps {
  quiz: StudentQuiz;
  onReload: () => Promise<void>;
  nowMs?: number;
}

type WindowState = "upcoming" | "open" | "closed";

function getWindowState(opensAt: string, closesAt: string, nowMs: number): WindowState {
  const opensMs = new Date(opensAt).getTime();
  const closesMs = new Date(closesAt).getTime();
  if (!Number.isNaN(opensMs) && nowMs < opensMs) {
    return "upcoming";
  }
  if (!Number.isNaN(closesMs) && nowMs > closesMs) {
    return "closed";
  }
  return "open";
}

export function QuizStartCard({ quiz, onReload, nowMs }: QuizStartCardProps) {
  const router = useRouter();
  const { fetchWithAuth } = useAuth();

  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renderedAtMs] = useState<number>(() => nowMs ?? Date.now());

  const effectiveNow = nowMs ?? renderedAtMs;
  const windowState = getWindowState(
    quiz.assignment.opens_at,
    quiz.assignment.closes_at,
    effectiveNow,
  );
  const hasActiveAttempt = Boolean(quiz.active_attempt_id);
  const attemptsExhausted = quiz.attempts_used >= quiz.max_attempts;

  let disabledReason: string | null = null;
  if (!hasActiveAttempt) {
    if (windowState === "upcoming") {
      disabledReason = `Opens on ${formatAlmatyDateTime(quiz.assignment.opens_at)}.`;
    } else if (windowState === "closed") {
      disabledReason = `Closed on ${formatAlmatyDateTime(quiz.assignment.closes_at)}.`;
    } else if (attemptsExhausted) {
      disabledReason = "You have used all available attempts for this quiz.";
    }
  }

  async function handleStart() {
    if (isStarting || disabledReason) return;
    setError(null);
    setIsStarting(true);
    try {
      const attempt = await startAttempt(fetchWithAuth, quiz.id);
      router.push(`/attempts/${encodeURIComponent(attempt.id)}`);
    } catch (err) {
      if (err instanceof QuizApiError && err.code === "attempt_in_progress") {
        await onReload();
        setIsStarting(false);
        return;
      }
      if (err instanceof QuizApiError) {
        setError(err.message);
      } else {
        setError("Unable to start the quiz. Please try again.");
      }
      setIsStarting(false);
    }
  }

  return (
    <section className="mx-auto max-w-[680px] space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-medium text-secondary underline underline-offset-4 hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Back to dashboard</span>
        </Link>
      </div>

      <div className="rounded-[8px] border border-border bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          {hasActiveAttempt ? (
            <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-warning/30 bg-[#FFFBEB] px-2.5 py-1 text-[13px] font-medium text-warning">
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              In progress
            </span>
          ) : windowState === "open" && !attemptsExhausted ? (
            <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-selected px-2.5 py-1 text-[13px] font-medium text-accent">
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Open
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-selected px-2.5 py-1 text-[13px] font-medium text-secondary">
              <Clock className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              {windowState === "upcoming"
                ? "Not open yet"
                : windowState === "closed"
                  ? "Closed"
                  : "No attempts left"}
            </span>
          )}
          <span className="text-[13px] text-secondary">Course: {quiz.course_id}</span>
        </div>

        <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight text-ink">
          {quiz.title}
        </h1>

        <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-border pt-6 sm:grid-cols-2">
          <div>
            <dt className="flex items-center gap-2 text-[13px] text-secondary">
              <HelpCircle
                className="h-4 w-4 shrink-0 text-secondary"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Questions</span>
            </dt>
            <dd className="mt-1 pl-6 text-[15px] font-medium text-ink">
              {quiz.question_count}
            </dd>
          </div>

          <div>
            <dt className="flex items-center gap-2 text-[13px] text-secondary">
              <Clock
                className="h-4 w-4 shrink-0 text-secondary"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Time limit</span>
            </dt>
            <dd className="mt-1 pl-6 text-[15px] font-medium text-ink">
              {formatDuration(quiz.time_limit_sec)}
            </dd>
          </div>

          <div>
            <dt className="flex items-center gap-2 text-[13px] text-secondary">
              <RotateCcw
                className="h-4 w-4 shrink-0 text-secondary"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Attempts used</span>
            </dt>
            <dd className="mt-1 pl-6 text-[15px] font-medium text-ink">
              {quiz.attempts_used} / {quiz.max_attempts}
            </dd>
          </div>

          <div>
            <dt className="flex items-center gap-2 text-[13px] text-secondary">
              <Calendar
                className="h-4 w-4 shrink-0 text-secondary"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Availability</span>
            </dt>
            <dd className="mt-1 pl-6 text-[13px] leading-5 text-ink">
              <div>From: {formatAlmatyDateTime(quiz.assignment.opens_at)}</div>
              <div>Until: {formatAlmatyDateTime(quiz.assignment.closes_at)}</div>
            </dd>
          </div>
        </dl>

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mt-6 flex items-start gap-2.5 rounded-[6px] border border-error-border bg-error-bg px-3 py-2.5 text-[13px] leading-5 text-error-text"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6 border-t border-border pt-6">
          {hasActiveAttempt && quiz.active_attempt_id ? (
            <Link
              href={`/attempts/${encodeURIComponent(quiz.active_attempt_id)}`}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] bg-accent px-5 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover"
            >
              <span>Resume attempt</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </Link>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleStart}
                disabled={isStarting || Boolean(disabledReason)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] bg-accent px-5 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
              >
                {isStarting && (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{isStarting ? "Starting attempt..." : "Start attempt"}</span>
              </button>
              {disabledReason && (
                <p className="text-[13px] text-secondary">{disabledReason}</p>
              )}
            </div>
          )}

          <p className="mt-4 text-[13px] leading-5 text-secondary">
            The countdown timer is controlled by the server clock and continues running once
            your attempt starts. Answers are saved automatically.
          </p>
        </div>
      </div>
    </section>
  );
}
