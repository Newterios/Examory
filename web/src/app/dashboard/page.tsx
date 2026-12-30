"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  GraduationCap,
  LogOut,
  RotateCw,
} from "lucide-react";
import { FreshnessBanner } from "@/components/ui/FreshnessBanner";
import { AuthApiError } from "@/lib/auth/api";
import { useAuth } from "@/lib/auth/context";
import { authNavigation } from "@/lib/auth/navigation";
import { listAllQuizzes } from "@/lib/quizzes/api";
import {
  formatAlmatyDateTime,
  formatDuration,
  getQuizWindowStatus,
  isUuid,
  sortStudentQuizzes,
  type QuizWindowStatus,
} from "@/lib/quizzes/format";
import type { StudentQuizListItem } from "@/lib/quizzes/types";

const ROLE_LABELS: Record<string, string> = {
  student: "Student",
  teacher: "Teacher",
  admin: "Administrator",
  system: "System",
};

const WINDOW_STATUS_LABELS: Record<QuizWindowStatus, string> = {
  open: "Open",
  upcoming: "Upcoming",
  closed: "Closed",
};

export default function DashboardPage() {
  const router = useRouter();
  const {
    user,
    isInitializing,
    connectionError,
    bootstrapError,
    signOut,
    retrySession,
    fetchWithAuth,
  } = useAuth();
  const userId = user?.id;
  const userRole = user?.role;

  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);

  const [quizzes, setQuizzes] = useState<StudentQuizListItem[]>([]);
  const [quizzesNowMs, setQuizzesNowMs] = useState<number>(() => Date.now());
  const [quizzesTruncated, setQuizzesTruncated] = useState(false);
  const [isLoadingQuizzes, setIsLoadingQuizzes] = useState(true);
  const [quizzesError, setQuizzesError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [staleError, setStaleError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const hasLoadedQuizzesRef = useRef(false);

  const handleRefreshQuizzes = useCallback(() => {
    setIsLoadingQuizzes(true);
    setQuizzesError(null);
    setStaleError(null);
    setReloadCount((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!isInitializing && !userId && !bootstrapError) {
      router.replace("/login");
    }
  }, [isInitializing, userId, bootstrapError, router]);

  useEffect(() => {
    if (isInitializing || !userId || userRole !== "student") {
      return;
    }

    let active = true;
    listAllQuizzes(fetchWithAuth, { pageSize: 20 })
      .then((result) => {
        if (!active) return;
        const parsedServerMs = result.serverTime
          ? new Date(result.serverTime).getTime()
          : Number.NaN;
        const referenceNowMs = Number.isNaN(parsedServerMs)
          ? Date.now()
          : parsedServerMs;
        setQuizzesNowMs(referenceNowMs);
        setQuizzesTruncated(result.truncated);

        if (result.items.length > 0) {
          hasLoadedQuizzesRef.current = true;
          setQuizzes(sortStudentQuizzes(result.items, referenceNowMs));
          setLastUpdatedAt(new Date().toISOString());
          if (result.error) {
            setStaleError(result.error.message);
            setQuizzesError(null);
          } else {
            setStaleError(null);
            setQuizzesError(null);
          }
          return;
        }

        if (result.error) {
          if (hasLoadedQuizzesRef.current) {
            setStaleError(result.error.message);
            setQuizzesError(null);
          } else {
            setQuizzes([]);
            setQuizzesError(result.error.message);
          }
          return;
        }

        hasLoadedQuizzesRef.current = true;
        setQuizzes([]);
        setLastUpdatedAt(new Date().toISOString());
        setStaleError(null);
        setQuizzesError(null);
      })
      .finally(() => {
        if (!active) return;
        setIsLoadingQuizzes(false);
      });

    return () => {
      active = false;
    };
  }, [isInitializing, userId, userRole, fetchWithAuth, reloadCount]);

  async function handleSignOut() {
    if (isSigningOut) return;
    setSignOutError(null);
    setIsSigningOut(true);
    try {
      await signOut();
      authNavigation.replaceLocation("/login");
    } catch (err) {
      setSignOutError(
        err instanceof AuthApiError
          ? err.message
          : "Could not sign out right now. Please check your connection and try again.",
      );
      setIsSigningOut(false);
    }
  }

  async function handleRetryConnection() {
    if (isRetrying) return;
    setIsRetrying(true);
    try {
      await retrySession();
    } finally {
      setIsRetrying(false);
    }
  }

  if (bootstrapError && !user) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="flex min-h-screen items-center justify-center bg-page px-4 py-12"
      >
        <div className="w-full max-w-[420px] space-y-4 rounded-[8px] border border-border bg-surface p-6 sm:p-8">
          <div
            role="alert"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-[6px] border border-error-border bg-error-bg px-3 py-2.5 text-[13px] leading-5 text-error-text"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{bootstrapError}</span>
          </div>
          <button
            type="button"
            onClick={handleRetryConnection}
            disabled={isRetrying}
            className="flex h-[44px] w-full items-center justify-center rounded-[6px] bg-accent px-4 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
          >
            {isRetrying ? "Retrying..." : "Retry"}
          </button>
        </div>
      </main>
    );
  }

  if (isInitializing || !user) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="flex min-h-screen items-center justify-center bg-page px-4"
      >
        <p role="status" aria-busy="true" className="text-[15px] text-secondary">
          Loading session...
        </p>
      </main>
    );
  }

  const groupLabel = !user.group_id
    ? "Not assigned"
    : isUuid(user.group_id)
      ? "Assigned"
      : user.group_id;

  return (
    <div className="min-h-screen bg-page">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-selected text-accent">
              <GraduationCap className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span className="text-[16px] font-semibold text-ink">Examory</span>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={isSigningOut}
            className="flex h-[44px] items-center gap-2 rounded-[6px] border border-border-control bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>{isSigningOut ? "Signing out..." : "Sign out"}</span>
          </button>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-[1040px] space-y-6 px-4 py-8 sm:px-6"
      >
        {connectionError && (
          <div
            role="alert"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-error-border bg-error-bg px-4 py-3 text-[13px] leading-5 text-error-text"
          >
            <span className="flex items-start gap-2">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>{connectionError}</span>
            </span>
            <button
              type="button"
              onClick={handleRetryConnection}
              disabled={isRetrying}
              className="flex h-[44px] shrink-0 items-center justify-center rounded-[6px] border border-error-text bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected disabled:cursor-not-allowed disabled:text-secondary"
            >
              {isRetrying ? "Retrying..." : "Retry"}
            </button>
          </div>
        )}

        {signOutError && (
          <div
            role="alert"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-error-border bg-error-bg px-4 py-3 text-[13px] leading-5 text-error-text"
          >
            <span className="flex items-start gap-2">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>You are still signed in. {signOutError}</span>
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="flex h-[44px] shrink-0 items-center justify-center rounded-[6px] border border-error-text bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected disabled:cursor-not-allowed disabled:text-secondary"
            >
              {isSigningOut ? "Retrying..." : "Retry"}
            </button>
          </div>
        )}

        <div className="space-y-1">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
            Welcome, {user.display_name}
          </h1>
          <p className="text-[15px] leading-[1.5] text-secondary">
            Signed in as {user.email}
          </p>
        </div>

        <section className="rounded-[8px] border border-border bg-surface p-6">
          <h2 className="text-[16px] font-semibold text-ink">Account</h2>
          <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
            <div>
              <dt className="text-[13px] text-secondary">Role</dt>
              <dd className="mt-1 text-[15px] font-medium text-ink">
                {ROLE_LABELS[user.role] ?? user.role}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-secondary">Status</dt>
              <dd className="mt-1 text-[15px] font-medium capitalize text-ink">
                {user.status}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-secondary">Group</dt>
              <dd className="mt-1 text-[15px] font-medium text-ink">{groupLabel}</dd>
            </div>
          </dl>
        </section>

        {user.role === "student" ? (
          <section className="rounded-[8px] border border-border bg-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-ink">Assigned quizzes</h2>
              <button
                type="button"
                onClick={handleRefreshQuizzes}
                disabled={isLoadingQuizzes}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-border-control bg-surface px-3 text-[13px] font-medium text-ink hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
              >
                <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>

            <div className="mt-4 space-y-4 border-t border-border pt-4">
              <FreshnessBanner
                lastUpdatedAt={lastUpdatedAt}
                staleError={staleError}
                onRetry={handleRefreshQuizzes}
                isRetrying={isLoadingQuizzes}
              />

              {quizzesError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-error-border bg-error-bg px-3.5 py-3 text-[13px] text-error-text"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span>{quizzesError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshQuizzes}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-error-text bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected"
                  >
                    <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              {quizzesTruncated && (
                <p role="status" className="text-[13px] text-secondary">
                  Showing the first loaded quizzes. Some older entries were omitted because
                  the page limit was reached.
                </p>
              )}

              {isLoadingQuizzes && lastUpdatedAt === null ? (
                <p role="status" aria-busy="true" className="text-[15px] text-secondary">
                  Loading assigned quizzes...
                </p>
              ) : quizzes.length === 0 && !quizzesError ? (
                <p className="text-[15px] text-secondary">
                  No quizzes are assigned to your group yet.
                </p>
              ) : quizzes.length > 0 ? (
                <ul className="divide-y divide-border">
                  {quizzes.map((quiz) => {
                    const windowStatus = getQuizWindowStatus(quiz, quizzesNowMs);
                    return (
                      <li
                        key={quiz.id}
                        className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[16px] font-semibold text-ink">
                              {quiz.title}
                            </h3>
                            <span
                              className={`inline-flex items-center rounded-[6px] border px-2 py-0.5 text-[12px] font-medium ${
                                windowStatus === "open"
                                  ? "border-accent bg-selected text-accent"
                                  : "border-border-control bg-page text-secondary"
                              }`}
                            >
                              {WINDOW_STATUS_LABELS[windowStatus]}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-secondary">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                              {formatDuration(quiz.time_limit_sec)}
                            </span>
                            <span>Max attempts: {quiz.max_attempts}</span>
                            <span>
                              Closes: {formatAlmatyDateTime(quiz.assignment.closes_at)}
                            </span>
                          </div>
                        </div>
                        <Link
                          href={`/quizzes/${encodeURIComponent(quiz.id)}`}
                          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[6px] bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-hover"
                        >
                          <span>Open quiz</span>
                          <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          </section>
        ) : user.role === "teacher" ? (
          <section className="rounded-[8px] border border-border bg-surface p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <h2 className="text-[16px] font-semibold text-ink">Risk review</h2>
                <p className="text-[15px] leading-[1.5] text-secondary">
                  Inspect behavioral anomaly signals, view evidence, and confirm or
                  dismiss with a reason. Decisions never change grades.
                </p>
              </div>
              <Link
                href="/risks"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[6px] bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-hover"
              >
                <span>Open risk review</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : (
          <section className="rounded-[8px] border border-border bg-surface p-6">
            <h2 className="text-[16px] font-semibold text-ink">Account views</h2>
            <p className="mt-2 text-[15px] leading-[1.5] text-secondary">
              Quiz taking is available to student accounts, and risk review is available
              to teachers.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
