"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, GraduationCap, RotateCw } from "lucide-react";
import { AttemptResultView } from "@/components/quizzes/AttemptResultView";
import { QuizRunner } from "@/components/quizzes/QuizRunner";
import { useAuth } from "@/lib/auth/context";
import { getAttempt, QuizApiError } from "@/lib/quizzes/api";
import type { AttemptView } from "@/lib/quizzes/types";

function AttemptPageContent() {
  const params = useParams<{ attemptId: string }>();
  const router = useRouter();
  const { user, isInitializing, bootstrapError, fetchWithAuth } = useAuth();

  const userId = user?.id;
  const userRole = user?.role;
  const attemptId = params.attemptId;

  const [attempt, setAttempt] = useState<AttemptView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const hasLoadedRef = useRef(false);

  const handleRetry = useCallback(() => {
    if (!hasLoadedRef.current) {
      setIsLoading(true);
    }
    setError(null);
    setReloadCount((n) => n + 1);
  }, []);

  useEffect(() => {
    if (isInitializing) return;
    if (!userId) {
      if (!bootstrapError) {
        router.replace("/login");
      }
      return;
    }

    let active = true;
    getAttempt(fetchWithAuth, attemptId)
      .then((data) => {
        if (!active) return;
        hasLoadedRef.current = true;
        setAttempt(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        const message =
          err instanceof QuizApiError
            ? err.message
            : "Unable to load this attempt. Please try again.";
        setError(message);
      })
      .finally(() => {
        if (!active) return;
        setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isInitializing, userId, userRole, bootstrapError, router, fetchWithAuth, attemptId, reloadCount]);

  return (
    <div className="min-h-screen bg-page">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex min-h-[44px] items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-selected text-accent">
              <GraduationCap className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span className="text-[16px] font-semibold text-ink">Examory</span>
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-medium text-secondary underline underline-offset-4 hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Dashboard</span>
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-[1040px] space-y-4 px-4 py-8 sm:px-6"
      >
        {isInitializing || (isLoading && !attempt) ? (
          <div
            role="status"
            aria-busy="true"
            className="rounded-[8px] border border-border bg-surface p-6 text-[15px] text-secondary"
          >
            Loading attempt...
          </div>
        ) : !userId ? null : error && !attempt ? (
          <div className="mx-auto max-w-[640px] space-y-4 rounded-[8px] border border-error-border bg-error-bg p-6 text-error-text">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <div className="space-y-1">
                <h1 className="text-[16px] font-semibold">Unable to open attempt</h1>
                <p className="text-[13px] leading-5">{error}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-error-text bg-surface px-4 text-[13px] font-medium text-error-text hover:bg-selected"
              >
                <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>Retry</span>
              </button>
              <Link
                href="/dashboard"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-border-control bg-surface px-4 text-[13px] font-medium text-ink hover:bg-selected"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>Back to dashboard</span>
              </Link>
            </div>
          </div>
        ) : attempt ? (
          <>
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-error-text bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected"
                >
                  <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}
            {attempt.status === "in_progress" ? (
              <QuizRunner key={attempt.id} initialAttempt={attempt} />
            ) : (
              <AttemptResultView
                status={attempt.status}
                attemptNo={attempt.attempt_no}
                finishedAt={attempt.finished_at}
                result={attempt.result}
              />
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}

export default function AttemptPage() {
  return (
    <Suspense
      fallback={
        <main
          id="main-content"
          tabIndex={-1}
          className="flex min-h-screen items-center justify-center bg-page px-4"
        >
          <p role="status" aria-busy="true" className="text-[15px] text-secondary">
            Loading attempt...
          </p>
        </main>
      }
    >
      <AttemptPageContent />
    </Suspense>
  );
}
