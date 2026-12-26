"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCw,
  Send,
} from "lucide-react";
import { useAuth } from "@/lib/auth/context";
import {
  createSubmitIdempotencyKey,
  getAttempt,
  markQuestionShown,
  QuizApiError,
  saveAnswer,
  submitAttempt,
} from "@/lib/quizzes/api";
import { formatCountdown } from "@/lib/quizzes/format";
import type { AttemptView, QuestionView } from "@/lib/quizzes/types";
import { AttemptResultView } from "./AttemptResultView";

interface QuizRunnerProps {
  initialAttempt: AttemptView;
}

type QuestionSaveState =
  | { state: "idle" }
  | { state: "saving" }
  | { state: "saved" }
  | { state: "error"; message: string; retryIds: string[] };

const LOW_TIME_THRESHOLD_MS = 5 * 60 * 1000;
const CRITICAL_TIME_THRESHOLD_MS = 60 * 1000;

export function QuizRunner({ initialAttempt }: QuizRunnerProps) {
  const { fetchWithAuth } = useAuth();

  const [attempt, setAttempt] = useState<AttemptView>(initialAttempt);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number>(initialAttempt.remaining_ms);
  const [timeAnnouncement, setTimeAnnouncement] = useState("");
  const [saveStates, setSaveStates] = useState<Record<string, QuestionSaveState>>({});
  const [shownWarning, setShownWarning] = useState<string | null>(null);

  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const deadlineMsRef = useRef<number | null>(null);
  const isSubmittingRef = useRef(false);
  const executeSubmitRef = useRef<(isAuto: boolean) => Promise<void>>(async () => {});
  const announcedRef = useRef<{ fiveMin: boolean; oneMin: boolean }>({
    fiveMin: false,
    oneMin: false,
  });
  const autoSubmitTriggeredRef = useRef(false);
  const reloadingFinalRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(
    createSubmitIdempotencyKey(initialAttempt.id),
  );

  const shownSetRef = useRef<Set<string>>(
    new Set(initialAttempt.questions.filter((q) => q.shown).map((q) => q.id)),
  );
  const shownPromisesRef = useRef<Map<string, Promise<void>>>(new Map());
  const saveSeqRef = useRef<Map<string, number>>(new Map());
  const saveQueuesRef = useRef<Map<string, Promise<void>>>(new Map());

  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const submitButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const sortedQuestions = useMemo(
    () => [...attempt.questions].sort((a, b) => a.index - b.index),
    [attempt.questions],
  );
  const activeQuestion: QuestionView | undefined = sortedQuestions[currentIndex];
  const totalQuestions = sortedQuestions.length;

  const answeredCount = useMemo(
    () => sortedQuestions.filter((q) => q.selected_option_ids.length > 0).length,
    [sortedQuestions],
  );
  const unansweredCount = totalQuestions - answeredCount;
  const savingCount = useMemo(
    () => Object.values(saveStates).filter((s) => s.state === "saving").length,
    [saveStates],
  );
  const progressPct =
    totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const reloadFinalizedAttempt = useCallback(async () => {
    if (reloadingFinalRef.current) return;
    reloadingFinalRef.current = true;
    try {
      const latest = await getAttempt(fetchWithAuth, attempt.id);
      setAttempt(latest);
      setRemainingMs(latest.remaining_ms);
      setIsSubmitOpen(false);
    } catch {
      setSubmitError("This attempt has ended. Please refresh the page to view your result.");
    } finally {
      reloadingFinalRef.current = false;
    }
  }, [attempt.id, fetchWithAuth]);

  const executeSubmit = useCallback(
    async (isAuto: boolean) => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      setSubmitError(null);
      try {
        const result = await submitAttempt(
          fetchWithAuth,
          attempt.id,
          idempotencyKeyRef.current,
        );
        setAttempt((prev) => ({
          ...prev,
          status:
            result.status === "timed_out" ? "timed_out" : "submitted",
          finished_at: result.finished_at,
          remaining_ms: 0,
          result,
        }));
        setRemainingMs(0);
        setIsSubmitOpen(false);
      } catch (err) {
        if (
          err instanceof QuizApiError &&
          (err.code === "time_over" || err.code === "attempt_finalized")
        ) {
          await reloadFinalizedAttempt();
          return;
        }
        const message =
          err instanceof QuizApiError
            ? err.message
            : "Unable to submit your attempt. Please try again.";
        setSubmitError(
          isAuto
            ? `Time expired, but automatic submission failed: ${message}`
            : message,
        );
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    [attempt.id, fetchWithAuth, reloadFinalizedAttempt],
  );

  useEffect(() => {
    executeSubmitRef.current = executeSubmit;
  }, [executeSubmit]);

  // Anchor server-synced deadline only when the attempt changes (never on retry).
  useEffect(() => {
    if (attempt.status !== "in_progress") return;
    deadlineMsRef.current = Date.now() + attempt.remaining_ms;
  }, [attempt.id, attempt.status, attempt.remaining_ms]);

  // Tick countdown timer independently of submit state.
  useEffect(() => {
    if (attempt.status !== "in_progress") return;

    const tick = () => {
      if (deadlineMsRef.current === null) return;
      const nextRemaining = Math.max(0, deadlineMsRef.current - Date.now());
      setRemainingMs(nextRemaining);

      if (
        nextRemaining > 0 &&
        nextRemaining <= CRITICAL_TIME_THRESHOLD_MS &&
        !announcedRef.current.oneMin
      ) {
        announcedRef.current.oneMin = true;
        announcedRef.current.fiveMin = true;
        setTimeAnnouncement("1 minute remaining.");
      } else if (
        nextRemaining > CRITICAL_TIME_THRESHOLD_MS &&
        nextRemaining <= LOW_TIME_THRESHOLD_MS &&
        !announcedRef.current.fiveMin
      ) {
        announcedRef.current.fiveMin = true;
        setTimeAnnouncement("5 minutes remaining.");
      }

      if (nextRemaining === 0 && !autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        void executeSubmitRef.current(true);
      }
    };

    const intervalId = setInterval(tick, 500);
    return () => clearInterval(intervalId);
  }, [attempt.status]);

  const ensureQuestionShown = useCallback(
    (questionId: string, options?: { force?: boolean }): Promise<void> => {
      if (!options?.force) {
        if (shownSetRef.current.has(questionId)) {
          return Promise.resolve();
        }
        const existing = shownPromisesRef.current.get(questionId);
        if (existing) {
          return existing;
        }
      }

      const promise = markQuestionShown(fetchWithAuth, attempt.id, questionId)
        .then(() => {
          shownSetRef.current.add(questionId);
          setShownWarning(null);
          setAttempt((prev) => ({
            ...prev,
            questions: prev.questions.map((q) =>
              q.id === questionId ? { ...q, shown: true } : q,
            ),
          }));
        })
        .catch(async (err) => {
          shownPromisesRef.current.delete(questionId);
          if (
            err instanceof QuizApiError &&
            (err.code === "time_over" || err.code === "attempt_finalized")
          ) {
            await reloadFinalizedAttempt();
            throw err;
          }
          setShownWarning(
            "Could not record question view time yet. Saving an answer will retry automatically.",
          );
          throw err;
        });

      shownPromisesRef.current.set(questionId, promise);
      return promise;
    },
    [attempt.id, fetchWithAuth, reloadFinalizedAttempt],
  );

  // Mark active question as shown once when first displayed.
  useEffect(() => {
    if (attempt.status !== "in_progress" || !activeQuestion) return;
    if (shownSetRef.current.has(activeQuestion.id)) return;
    void ensureQuestionShown(activeQuestion.id).catch(() => {
      // Handled inside ensureQuestionShown via non-blocking warning.
    });
  }, [activeQuestion, attempt.status, ensureQuestionShown]);

  // Modal keyboard focus trap and Escape dismissal.
  useEffect(() => {
    if (!isSubmitOpen) return;
    cancelButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) {
        setIsSubmitOpen(false);
        submitButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitOpen, isSubmitting]);

  const persistAnswer = useCallback(
    (questionId: string, selectedOptionIds: string[]) => {
      const nextSeq = (saveSeqRef.current.get(questionId) ?? 0) + 1;
      saveSeqRef.current.set(questionId, nextSeq);

      setAttempt((prev) => ({
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === questionId
            ? { ...q, selected_option_ids: selectedOptionIds }
            : q,
        ),
      }));
      setSaveStates((prev) => ({
        ...prev,
        [questionId]: { state: "saving" },
      }));

      const previous = saveQueuesRef.current.get(questionId) ?? Promise.resolve();
      const current = previous
        .catch(() => {
          // Keep the queue moving even if a previous save failed.
        })
        .then(async () => {
          try {
            if (!shownSetRef.current.has(questionId)) {
              await ensureQuestionShown(questionId);
            }
          } catch (err) {
            if (
              err instanceof QuizApiError &&
              (err.code === "time_over" || err.code === "attempt_finalized")
            ) {
              return;
            }
            if (saveSeqRef.current.get(questionId) === nextSeq) {
              setSaveStates((prev) => ({
                ...prev,
                [questionId]: {
                  state: "error",
                  message:
                    err instanceof QuizApiError
                      ? err.message
                      : "Could not register this question before saving. Please retry.",
                  retryIds: selectedOptionIds,
                },
              }));
            }
            return;
          }

          try {
            await saveAnswer(fetchWithAuth, attempt.id, questionId, selectedOptionIds);
          } catch (err) {
            if (err instanceof QuizApiError && err.code === "question_not_shown") {
              try {
                await ensureQuestionShown(questionId, { force: true });
                await saveAnswer(
                  fetchWithAuth,
                  attempt.id,
                  questionId,
                  selectedOptionIds,
                );
              } catch (retryErr) {
                if (
                  retryErr instanceof QuizApiError &&
                  (retryErr.code === "time_over" ||
                    retryErr.code === "attempt_finalized")
                ) {
                  await reloadFinalizedAttempt();
                  return;
                }
                if (saveSeqRef.current.get(questionId) === nextSeq) {
                  setSaveStates((prev) => ({
                    ...prev,
                    [questionId]: {
                      state: "error",
                      message:
                        retryErr instanceof QuizApiError
                          ? retryErr.message
                          : "Failed to save your answer.",
                      retryIds: selectedOptionIds,
                    },
                  }));
                }
                return;
              }
            } else if (
              err instanceof QuizApiError &&
              (err.code === "time_over" || err.code === "attempt_finalized")
            ) {
              await reloadFinalizedAttempt();
              return;
            } else {
              if (saveSeqRef.current.get(questionId) === nextSeq) {
                setSaveStates((prev) => ({
                  ...prev,
                  [questionId]: {
                    state: "error",
                    message:
                      err instanceof QuizApiError
                        ? err.message
                        : "Failed to save your answer.",
                    retryIds: selectedOptionIds,
                  },
                }));
              }
              return;
            }
          }

          if (saveSeqRef.current.get(questionId) === nextSeq) {
            setSaveStates((prev) => ({
              ...prev,
              [questionId]: { state: "saved" },
            }));
          }
        });

      saveQueuesRef.current.set(questionId, current);
    },
    [attempt.id, ensureQuestionShown, fetchWithAuth, reloadFinalizedAttempt],
  );

  function handleOptionChange(question: QuestionView, optionId: string) {
    if (attempt.status !== "in_progress" || isSubmitting) return;
    let nextIds: string[];
    if (question.selection === "single") {
      nextIds = [optionId];
    } else {
      const exists = question.selected_option_ids.includes(optionId);
      nextIds = exists
        ? question.selected_option_ids.filter((id) => id !== optionId)
        : [...question.selected_option_ids, optionId];
    }
    persistAnswer(question.id, nextIds);
  }

  if (attempt.status !== "in_progress") {
    return (
      <AttemptResultView
        status={attempt.status}
        attemptNo={attempt.attempt_no}
        finishedAt={attempt.finished_at}
        result={attempt.result}
      />
    );
  }

  const isLowTime = remainingMs <= LOW_TIME_THRESHOLD_MS;
  const activeSaveState: QuestionSaveState = activeQuestion
    ? saveStates[activeQuestion.id] ?? { state: "idle" }
    : { state: "idle" };

  return (
    <div className="space-y-6">
      {/* Screen-reader timer announcements (only at 5m and 1m milestones) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {timeAnnouncement}
      </div>

      {/* Top status bar: timer, progress, submit */}
      <div className="rounded-[8px] border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[16px] font-semibold text-ink">
                Attempt #{attempt.attempt_no}
              </span>
              <span className="text-[13px] text-secondary">
                {answeredCount} of {totalQuestions} answered
              </span>
            </div>
            <div
              className="h-[4px] w-full max-w-[260px] overflow-hidden rounded-[2px] bg-track"
              role="progressbar"
              aria-label="Quiz progress"
              aria-valuenow={answeredCount}
              aria-valuemin={0}
              aria-valuemax={totalQuestions}
            >
              <div
                className="h-full bg-accent transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border px-3 text-[15px] font-semibold tabular-nums ${
                isLowTime
                  ? "border-warning/40 bg-[#FFFBEB] text-warning"
                  : "border-border bg-selected text-ink"
              }`}
              aria-label={`Time remaining: ${formatCountdown(remainingMs)}${
                isLowTime ? ", low time" : ""
              }`}
            >
              {isLowTime ? (
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Clock className="h-4 w-4 shrink-0 text-secondary" strokeWidth={1.5} aria-hidden="true" />
              )}
              <span data-testid="quiz-timer">{formatCountdown(remainingMs)}</span>
              {isLowTime && (
                <span className="text-[13px] font-medium">Low time</span>
              )}
            </div>

            <button
              ref={submitButtonRef}
              type="button"
              onClick={() => {
                setSubmitError(null);
                setIsSubmitOpen(true);
              }}
              disabled={isSubmitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] bg-accent px-4 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
            >
              <Send className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Submit quiz</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline warning when auto-submit fails after timer hits zero */}
      {submitError && !isSubmitOpen && (
        <div
          role="alert"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>{submitError}</span>
          </div>
          <button
            type="button"
            onClick={() => void executeSubmit(true)}
            disabled={isSubmitting}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-error-border bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected"
          >
            <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Retry submit</span>
          </button>
        </div>
      )}

      {shownWarning && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-[6px] border border-warning/30 bg-[#FFFBEB] px-3 py-2.5 text-[13px] text-warning"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{shownWarning}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Question navigation panel */}
        <aside className="lg:col-span-3" aria-label="Question navigator">
          <div className="rounded-[8px] border border-border bg-surface p-4">
            <h2 className="text-[13px] font-semibold text-ink">Questions</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {sortedQuestions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = q.selected_option_ids.length > 0;
                const qSave = saveStates[q.id];
                const hasError = qSave?.state === "error";

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-current={isCurrent ? "step" : undefined}
                    aria-label={`Question ${idx + 1}${isCurrent ? ", current" : ""}${
                      isAnswered ? ", answered" : ", unanswered"
                    }${hasError ? ", save failed" : ""}`}
                    className={`relative flex h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-[6px] border px-2 text-[13px] font-medium transition-colors ${
                      isCurrent
                        ? "border-accent bg-accent text-white"
                        : hasError
                          ? "border-error-border bg-error-bg text-error-text"
                          : isAnswered
                            ? "border-accent/40 bg-selected text-ink hover:bg-track"
                            : "border-border bg-surface text-secondary hover:bg-selected hover:text-ink"
                    }`}
                  >
                    <span>{idx + 1}</span>
                    {isAnswered && !hasError && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    )}
                    {hasError && (
                      <AlertCircle
                        className="h-3.5 w-3.5 shrink-0"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-[13px] text-secondary">
              {unansweredCount === 0
                ? "All questions answered"
                : `${unansweredCount} unanswered`}
            </p>
          </div>
        </aside>

        {/* Active question card */}
        <section className="lg:col-span-9">
          {activeQuestion ? (
            <div className="rounded-[8px] border border-border bg-surface p-6">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-4">
                <div className="space-y-1">
                  <div className="text-[13px] font-medium text-secondary">
                    Question {currentIndex + 1} of {totalQuestions}
                    {" · "}
                    {activeQuestion.points}{" "}
                    {activeQuestion.points === 1 ? "point" : "points"}
                    {" · "}
                    {activeQuestion.selection === "multiple"
                      ? "Select all that apply"
                      : "Single choice"}
                  </div>
                </div>

                {/* Per-question save indicator */}
                <div className="min-h-[24px] text-[13px]" aria-live="polite">
                  {activeSaveState.state === "saving" && (
                    <span className="inline-flex items-center gap-1.5 text-secondary">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      Saving...
                    </span>
                  )}
                  {activeSaveState.state === "saved" && (
                    <span className="inline-flex items-center gap-1.5 text-accent">
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Saved
                    </span>
                  )}
                  {activeSaveState.state === "error" && (
                    <span className="inline-flex items-center gap-1.5 text-error-text">
                      <AlertCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Save failed
                    </span>
                  )}
                </div>
              </div>

              <fieldset className="mt-5">
                <legend className="text-[16px] font-semibold leading-6 text-ink">
                  {activeQuestion.text}
                </legend>

                <div className="mt-4 space-y-2.5">
                  {activeQuestion.options.map((option) => {
                    const checked = activeQuestion.selected_option_ids.includes(option.id);
                    const inputType =
                      activeQuestion.selection === "multiple" ? "checkbox" : "radio";
                    const inputId = `q-${activeQuestion.id}-opt-${option.id}`;

                    return (
                      <label
                        key={option.id}
                        htmlFor={inputId}
                        className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[6px] border px-3.5 py-2.5 text-[15px] leading-[1.5] transition-colors ${
                          checked
                            ? "border-accent bg-selected text-ink"
                            : "border-border bg-surface text-ink hover:bg-page"
                        }`}
                      >
                        <input
                          id={inputId}
                          name={`question-${activeQuestion.id}`}
                          type={inputType}
                          checked={checked}
                          onChange={() => handleOptionChange(activeQuestion, option.id)}
                          disabled={isSubmitting}
                          className="h-4 w-4 shrink-0 accent-[#1F3A5F]"
                        />
                        <span>{option.text}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {activeSaveState.state === "error" && (
                <div
                  role="alert"
                  className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-error-border bg-error-bg px-3 py-2.5 text-[13px] text-error-text"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span>{activeSaveState.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      persistAnswer(activeQuestion.id, activeSaveState.retryIds)
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-error-border bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected"
                  >
                    <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Retry save</span>
                  </button>
                </div>
              )}

              {/* Previous / Next controls */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
                <button
                  type="button"
                  onClick={() => setCurrentIndex((idx) => Math.max(0, idx - 1))}
                  disabled={currentIndex === 0}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-border bg-surface px-4 text-[13px] font-medium text-ink transition-colors hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  <span>Previous</span>
                </button>

                {currentIndex < totalQuestions - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((idx) => Math.min(totalQuestions - 1, idx + 1))
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-hover"
                  >
                    <span>Next</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitError(null);
                      setIsSubmitOpen(true);
                    }}
                    disabled={isSubmitting}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
                  >
                    <Send className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    <span>Review &amp; submit</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-[8px] border border-border bg-surface p-6 text-[15px] text-secondary">
              This attempt has no questions.
            </div>
          )}
        </section>
      </div>

      {/* Submit confirmation dialog */}
      {isSubmitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-dialog-title"
        >
          <div
            ref={dialogRef}
            className="w-full max-w-[440px] rounded-[8px] border border-border bg-surface p-6"
          >
            <h2
              id="submit-dialog-title"
              className="text-[22px] font-semibold leading-tight text-ink"
            >
              Submit quiz?
            </h2>
            <p className="mt-2 text-[15px] leading-[1.5] text-secondary">
              You have answered {answeredCount} of {totalQuestions} questions. Once
              submitted, you cannot change your answers.
            </p>

            {unansweredCount > 0 && (
              <div className="mt-4 flex items-start gap-2 rounded-[6px] border border-warning/30 bg-[#FFFBEB] px-3 py-2.5 text-[13px] text-warning">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>
                  {unansweredCount}{" "}
                  {unansweredCount === 1 ? "question is" : "questions are"} still
                  unanswered.
                </span>
              </div>
            )}

            {savingCount > 0 && (
              <div className="mt-4 flex items-center gap-2 text-[13px] text-secondary">
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                <span>Saving pending answers before submission...</span>
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-[6px] border border-error-border bg-error-bg px-3 py-2.5 text-[13px] text-error-text"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                ref={cancelButtonRef}
                type="button"
                onClick={() => {
                  setIsSubmitOpen(false);
                  submitButtonRef.current?.focus();
                }}
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-border bg-surface px-4 text-[13px] font-medium text-ink hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
              >
                Keep working
              </button>
              <button
                type="button"
                onClick={() => void executeSubmit(false)}
                disabled={isSubmitting || savingCount > 0}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] bg-accent px-4 text-[13px] font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
              >
                {isSubmitting && (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{isSubmitting ? "Submitting..." : "Confirm submit"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
