"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  RotateCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { FreshnessBanner } from "@/components/ui/FreshnessBanner";
import { useAuth } from "@/lib/auth/context";
import {
  GradingApiError,
  listRisks,
  OPAQUE_ID_PATTERN,
} from "@/lib/grading/api";
import {
  DEFAULT_RISK_NOTICE,
  EXPERIMENTAL_ANOMALY_NOTICE,
  type RiskLevel,
  type RiskSignal,
  type RiskStatus,
} from "@/lib/grading/types";
import { formatAlmatyDateTime } from "@/lib/quizzes/format";

const STATUS_OPTIONS: Array<{ value: "" | RiskStatus; label: string }> = [
  { value: "", label: "All" },
  { value: "open", label: "Open" },
  { value: "confirmed", label: "Confirmed" },
  { value: "dismissed", label: "Dismissed" },
];

export function RiskSeverityBadge({ level }: { level: RiskLevel }) {
  if (level === "high") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-error-border bg-error-bg px-2.5 py-1 text-[13px] font-medium text-error-text">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        High severity
      </span>
    );
  }
  if (level === "medium") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-warning bg-[#FFFBEB] px-2.5 py-1 text-[13px] font-medium text-warning">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        Medium severity
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-border-control bg-selected px-2.5 py-1 text-[13px] font-medium text-secondary">
      <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      Low severity
    </span>
  );
}

export function RiskStatusBadge({ status }: { status: RiskStatus }) {
  if (status === "confirmed") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-accent bg-selected px-2.5 py-1 text-[13px] font-medium text-accent">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        Confirmed
      </span>
    );
  }
  if (status === "dismissed") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-border-control bg-surface px-2.5 py-1 text-[13px] font-medium text-secondary">
        <XCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        Dismissed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-warning bg-[#FFFBEB] px-2.5 py-1 text-[13px] font-medium text-warning">
      <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      Pending review
    </span>
  );
}

export function RiskListPanel() {
  const { fetchWithAuth } = useAuth();

  const [statusFilter, setStatusFilter] = useState<"" | RiskStatus>("open");
  const [courseDraft, setCourseDraft] = useState("");
  const [quizDraft, setQuizDraft] = useState("");
  const [appliedCourse, setAppliedCourse] = useState("");
  const [appliedQuiz, setAppliedQuiz] = useState("");
  const [filterError, setFilterError] = useState<string | null>(null);

  const [items, setItems] = useState<RiskSignal[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>(DEFAULT_RISK_NOTICE);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [staleError, setStaleError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [loadedFilterKey, setLoadedFilterKey] = useState<string>("");

  const hasLoadedOnceRef = useRef(false);
  const lastFilterKeyRef = useRef<string>("");
  const requestGenRef = useRef(0);
  const listAbortRef = useRef<AbortController | null>(null);
  const loadMoreAbortRef = useRef<AbortController | null>(null);

  const filterKey = `${statusFilter}|${appliedCourse}|${appliedQuiz}`;

  const cancelInFlight = useCallback(() => {
    requestGenRef.current += 1;
    listAbortRef.current?.abort();
    listAbortRef.current = null;
    loadMoreAbortRef.current?.abort();
    loadMoreAbortRef.current = null;
    setIsLoadingMore(false);
  }, []);

  const triggerReload = useCallback(() => {
    cancelInFlight();
    setIsLoading(true);
    setError(null);
    setStaleError(null);
    setLoadMoreError(null);
    setNextCursor(null);
    setReloadCount((n) => n + 1);
  }, [cancelInFlight]);

  useEffect(() => {
    const gen = ++requestGenRef.current;
    listAbortRef.current?.abort();
    loadMoreAbortRef.current?.abort();
    loadMoreAbortRef.current = null;

    const controller = new AbortController();
    listAbortRef.current = controller;

    const isSameFilterRefresh =
      hasLoadedOnceRef.current && lastFilterKeyRef.current === filterKey;

    listRisks(
      fetchWithAuth,
      {
        status: statusFilter || undefined,
        courseId: appliedCourse || undefined,
        quizId: appliedQuiz || undefined,
        limit: 20,
      },
      { signal: controller.signal },
    )
      .then((page) => {
        if (controller.signal.aborted || gen !== requestGenRef.current) return;
        hasLoadedOnceRef.current = true;
        lastFilterKeyRef.current = filterKey;
        setLoadedFilterKey(filterKey);
        setItems(page.items);
        setNextCursor(page.next_cursor);
        if (page.notice) {
          setNotice(page.notice);
        }
        setLastUpdatedAt(new Date().toISOString());
        setStaleError(null);
        setError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted || gen !== requestGenRef.current) return;
        const message =
          err instanceof GradingApiError
            ? err.message
            : "Unable to load risk signals. Please try again.";
        if (isSameFilterRefresh) {
          setStaleError(message);
          setError(null);
        } else {
          lastFilterKeyRef.current = filterKey;
          setLoadedFilterKey(filterKey);
          setItems([]);
          setNextCursor(null);
          setError(message);
        }
      })
      .finally(() => {
        if (controller.signal.aborted || gen !== requestGenRef.current) return;
        setIsLoading(false);
      });

    return () => {
      controller.abort();
      loadMoreAbortRef.current?.abort();
    };
  }, [fetchWithAuth, statusFilter, appliedCourse, appliedQuiz, filterKey, reloadCount]);

  function handleStatusSelect(value: "" | RiskStatus) {
    if (value === statusFilter) return;
    cancelInFlight();
    setIsLoading(true);
    setError(null);
    setStaleError(null);
    setLoadMoreError(null);
    setNextCursor(null);
    setStatusFilter(value);
  }

  function handleApplyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const course = courseDraft.trim();
    const quiz = quizDraft.trim();
    if (course && !OPAQUE_ID_PATTERN.test(course)) {
      setFilterError(
        "Course ID may only contain letters, digits, underscores, or hyphens (max 64 characters).",
      );
      return;
    }
    if (quiz && !OPAQUE_ID_PATTERN.test(quiz)) {
      setFilterError(
        "Quiz ID may only contain letters, digits, underscores, or hyphens (max 64 characters).",
      );
      return;
    }
    cancelInFlight();
    setFilterError(null);
    setIsLoading(true);
    setError(null);
    setStaleError(null);
    setLoadMoreError(null);
    setNextCursor(null);
    setAppliedCourse(course);
    setAppliedQuiz(quiz);
    setReloadCount((n) => n + 1);
  }

  function handleClearFilters() {
    cancelInFlight();
    setFilterError(null);
    setCourseDraft("");
    setQuizDraft("");
    setIsLoading(true);
    setError(null);
    setStaleError(null);
    setLoadMoreError(null);
    setNextCursor(null);
    setStatusFilter("open");
    setAppliedCourse("");
    setAppliedQuiz("");
    setReloadCount((n) => n + 1);
  }

  async function handleLoadMore() {
    if (!nextCursor || isLoadingMore) return;
    const gen = requestGenRef.current;
    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;

    setIsLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await listRisks(
        fetchWithAuth,
        {
          status: statusFilter || undefined,
          courseId: appliedCourse || undefined,
          quizId: appliedQuiz || undefined,
          limit: 20,
          cursor: nextCursor,
        },
        { signal: controller.signal },
      );
      if (controller.signal.aborted || gen !== requestGenRef.current) return;
      setItems((prev) => [...prev, ...page.items]);
      setNextCursor(page.next_cursor);
      setLastUpdatedAt(new Date().toISOString());
      if (page.notice) {
        setNotice(page.notice);
      }
    } catch (err) {
      if (controller.signal.aborted || gen !== requestGenRef.current) return;
      setLoadMoreError(
        err instanceof GradingApiError
          ? err.message
          : "Unable to load more risk signals.",
      );
    } finally {
      if (!controller.signal.aborted && gen === requestGenRef.current) {
        setIsLoadingMore(false);
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
            Risk review
          </h1>
          <p className="text-[15px] leading-[1.5] text-secondary">
            Review explainable anomaly signals alongside quiz attempts. Human decision required.
          </p>
        </div>

        <button
          type="button"
          onClick={triggerReload}
          disabled={isLoading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-border-control bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
        >
          <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      <FreshnessBanner
        lastUpdatedAt={lastUpdatedAt}
        staleError={staleError}
        onRetry={triggerReload}
        isRetrying={isLoading}
      />

      {/* Human-in-the-loop notice banner */}
      <div className="flex items-start gap-2.5 rounded-[8px] border border-border bg-selected px-4 py-3 text-[13px] leading-5 text-ink">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.5} aria-hidden="true" />
        <span>{notice}</span>
      </div>

      {/* Filters */}
      <section
        aria-label="Filter risk signals"
        className="rounded-[8px] border border-border bg-surface p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Review state filter">
          {STATUS_OPTIONS.map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => handleStatusSelect(opt.value)}
                className={`inline-flex min-h-[44px] items-center rounded-[6px] border px-3.5 text-[13px] font-medium transition-colors ${
                  active
                    ? "border-accent bg-accent text-white"
                    : "border-border-control bg-surface text-ink hover:bg-selected"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={handleApplyFilters}
          className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-12 sm:items-end"
        >
          <div className="space-y-1 sm:col-span-4">
            <label htmlFor="course-filter" className="block text-[13px] font-medium text-ink">
              Course ID
            </label>
            <input
              id="course-filter"
              type="text"
              aria-invalid={Boolean(filterError)}
              aria-describedby={filterError ? "risk-filter-error" : undefined}
              value={courseDraft}
              onChange={(e) => setCourseDraft(e.target.value)}
              placeholder="e.g. c_10"
              className="block h-[44px] w-full rounded-[6px] border border-border-control bg-surface px-3 text-[15px] text-ink placeholder:text-secondary"
            />
          </div>

          <div className="space-y-1 sm:col-span-4">
            <label htmlFor="quiz-filter" className="block text-[13px] font-medium text-ink">
              Quiz ID
            </label>
            <input
              id="quiz-filter"
              type="text"
              aria-invalid={Boolean(filterError)}
              aria-describedby={filterError ? "risk-filter-error" : undefined}
              value={quizDraft}
              onChange={(e) => setQuizDraft(e.target.value)}
              placeholder="e.g. quiz-id"
              className="block h-[44px] w-full rounded-[6px] border border-border-control bg-surface px-3 text-[15px] text-ink placeholder:text-secondary"
            />
          </div>

          <div className="flex flex-wrap gap-2 sm:col-span-4 sm:justify-end">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-hover"
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-border-control bg-surface px-4 text-[13px] font-medium text-ink hover:bg-selected"
            >
              Clear
            </button>
          </div>
        </form>

        {filterError && (
          <div
            id="risk-filter-error"
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-[6px] border border-error-border bg-error-bg px-3 py-2 text-[13px] text-error-text"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>{filterError}</span>
          </div>
        )}
      </section>

      {/* Signal list */}
      {isLoading && loadedFilterKey !== filterKey ? (
        <div
          role="status"
          aria-busy="true"
          className="rounded-[8px] border border-border bg-surface p-6 text-[15px] text-secondary"
        >
          Loading risk signals...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-error-border bg-error-bg p-5 text-[13px] text-error-text"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={triggerReload}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-error-text bg-surface px-3.5 text-[13px] font-medium text-error-text hover:bg-selected"
          >
            <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[8px] border border-border bg-surface p-6">
          <h2 className="text-[16px] font-semibold text-ink">No matching risk signals</h2>
          <p className="mt-1.5 text-[15px] leading-[1.5] text-secondary">
            No signals match the current filters. Absence of a signal is not evidence of
            integrity. Pending or unscorable attempts are not listed here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {items.map((item) => (
              <li
                key={item.id}
                className="rounded-[8px] border border-border bg-surface p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2.5">
                    {item.category === "risk.behavior_anomaly" && (
                      <p className="rounded-[6px] border border-warning bg-[#FFFBEB] px-3 py-2 text-[13px] font-medium text-warning">
                        {EXPERIMENTAL_ANOMALY_NOTICE}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <RiskStatusBadge status={item.status} />
                      <RiskSeverityBadge level={item.level} />
                      <span className="text-[13px] text-secondary">
                        {item.risk_id} · {item.category}
                      </span>
                    </div>

                    <p className="text-[15px] leading-[1.5] text-ink">
                      {item.explanation}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-secondary">
                      <span>
                        Relative rank:{" "}
                        <strong className="font-medium text-ink">
                          {item.score.toFixed(3)}
                        </strong>
                      </span>
                      {item.course_id && <span>Course: {item.course_id}</span>}
                      {item.attempt && (
                        <>
                          <span>
                            Score: {item.attempt.score} / {item.attempt.max_score}
                          </span>
                          <span>
                            Submitted: {formatAlmatyDateTime(item.attempt.submitted_at)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <Link
                    href={`/risks/${encodeURIComponent(item.id)}`}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[6px] border border-border-control bg-surface px-4 text-[13px] font-medium text-ink transition-colors hover:bg-selected"
                  >
                    <span>Review signal</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>

          {loadMoreError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>{loadMoreError}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleLoadMore()}
                disabled={isLoadingMore}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-error-text bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected"
              >
                <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {nextCursor && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => void handleLoadMore()}
                disabled={isLoadingMore}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-border-control bg-surface px-5 text-[13px] font-medium text-ink hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
              >
                {isLoadingMore && (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{isLoadingMore ? "Loading..." : "Load more"}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
