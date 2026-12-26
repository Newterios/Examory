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
import { useAuth } from "@/lib/auth/context";
import { listQuizzes, QuizApiError } from "@/lib/quizzes/api";
import { formatAlmatyDateTime, formatDuration } from "@/lib/quizzes/format";
import type { StudentQuizListItem } from "@/lib/quizzes/types";

const ROLE_LABELS: Record<string, string> = {
  student: "Student",
  teacher: "Teacher",
  admin: "Administrator",
  system: "System",
};

export default function DashboardPage() {
  const router = useRouter();
  const { user, isInitializing, signOut, fetchWithAuth } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const [quizzes, setQuizzes] = useState<StudentQuizListItem[]>([]);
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
    if (!isInitializing && !user) {
      router.replace("/login");
    }
  }, [isInitializing, user, router]);

  useEffect(() => {
    if (isInitializing || user?.role !== "student") {
      return;
    }

    let active = true;
    listQuizzes(fetchWithAuth, { limit: 20 })
      .then((page) => {
        if (!active) return;
        hasLoadedQuizzesRef.current = true;
        setQuizzes(page.items);
        setLastUpdatedAt(new Date().toISOString());
        setStaleError(null);
        setQuizzesError(null);
      })
      .catch((err) => {
        if (!active) return;
        const message =
          err instanceof QuizApiError
            ? err.message
            : "Unable to load assigned quizzes. Please try again.";
        if (hasLoadedQuizzesRef.current) {
          setStaleError(message);
          setQuizzesError(null);
        } else {
          setQuizzes([]);
          setQuizzesError(message);
        }
      })
      .finally(() => {
        if (!active) return;
        setIsLoadingQuizzes(false);
      });

    return () => {
      active = false;
    };
  }, [isInitializing, user, fetchWithAuth, reloadCount]);

  async function handleSignOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await signOut();
    } finally {
      router.replace("/login");
    }
  }

  if (isInitializing || !user) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        role="status"
        aria-busy="true"
        className="flex min-h-screen items-center justify-center bg-page px-4"
      >
        <p className="text-[15px] text-secondary">Loading session...</p>
      </main>
    );
  }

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
            className="flex h-[44px] items-center gap-2 rounded-[6px] border border-border bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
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
              <dd className="mt-1 text-[15px] font-medium text-ink">
                {user.group_id ?? "Not assigned"}
              </dd>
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
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-border bg-surface px-3 text-[13px] font-medium text-ink hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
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
              {isLoadingQuizzes && lastUpdatedAt === null ? (
                <p role="status" aria-busy="true" className="text-[15px] text-secondary">
                  Loading assigned quizzes...
                </p>
              ) : quizzesError ? (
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
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-error-border bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected"
                  >
                    <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : quizzes.length === 0 ? (
                <p className="text-[15px] text-secondary">
                  No quizzes are assigned to your group yet.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {quizzes.map((quiz) => (
                    <li
                      key={quiz.id}
                      className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <h3 className="text-[16px] font-semibold text-ink">
                          {quiz.title}
                        </h3>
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
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : user.role === "teacher" || user.role === "admin" ? (
          <section className="rounded-[8px] border border-border bg-surface p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <h2 className="text-[16px] font-semibold text-ink">Risk review</h2>
                <p className="text-[15px] leading-[1.5] text-secondary">
                  {user.role === "teacher"
                    ? "Inspect behavioral anomaly signals, view evidence, and confirm or dismiss with a reason. Decisions never change grades."
                    : "Inspect behavioral anomaly signals and evidence in read-only mode. Only teachers can record review decisions."}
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
            <h2 className="text-[16px] font-semibold text-ink">Role notice</h2>
            <p className="mt-2 text-[15px] leading-[1.5] text-secondary">
              Quiz-taking screens are for student accounts, and risk review screens are for
              teachers and administrators.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
