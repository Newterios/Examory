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
  | { state: "pending"; pendingIds: string[] }
  | { state: "saving" }
  | { state: "saved" }
  | { state: "error"; message: string; retryIds: string[] };

const LOW_TIME_THRESHOLD_MS = 5 * 60 * 1000;
const CRITICAL_TIME_THRESHOLD_MS = 60 * 1000;
const SAVE_DEBOUNCE_MS = 800;
const AUTO_SUBMIT_SAVE_WAIT_MS = 1_500;
const FOCUS_RELOAD_MIN_GAP_MS = 1_000;

function sameOptionIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].map((id) => id.toLowerCase()).sort();
  const sortedB = [...b].map((id) => id.toLowerCase()).sort();
  return sortedA.every((value, idx) => value === sortedB[idx]);
}

function buildConfirmedMap(attempt: AttemptView): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const question of attempt.questions) {
    map[question.id] = [...question.selected_option_ids];
  }
  return map;
}

function buildSelectionMap(attempt: AttemptView): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const question of attempt.questions) {
    map.set(question.id, [...question.selected_option_ids]);
  }
  return map;
}

export function QuizRunner({ initialAttempt }: QuizRunnerProps) {
  const { fetchWithAuth } = useAuth();

  const [attempt, setAttempt] = useState<AttemptView>(initialAttempt);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number>(
    Math.max(0, initialAttempt.remaining_ms),
  );
  const [timeAnnouncement, setTimeAnnouncement] = useState("");
  const [saveStates, setSaveStates] = useState<Record<string, QuestionSaveState>>({});
  const [confirmedMap, setConfirmedMap] = useState<Record<string, string[]>>(() =>
    buildConfirmedMap(initialAttempt),
  );
  const [lastSelectionHints, setLastSelectionHints] = useState<Record<string, string>>(
    {},
  );
  const [shownWarning, setShownWarning] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [zeroCheckFailed, setZeroCheckFailed] = useState(false);

  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [isPreparingSubmit, setIsPreparingSubmit] = useState(false);
  const [allowSubmitWithoutUnsaved, setAllowSubmitWithoutUnsaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [unconfirmedOnSubmit, setUnconfirmedOnSubmit] = useState<number[]>([]);

  // Monotonic deadline anchored strictly to fresh server remaining_ms answers.
  const deadlinePerfMsRef = useRef<number | null>(null);
  const lastSyncPerfRef = useRef<number>(0);
  const wasPausedRef = useRef(false);
  const lastAppliedInitialRef = useRef<AttemptView | null>(null);
  const isSubmittingRef = useRef(false);
  const isCheckingZeroRef = useRef(false);
  const reloadingAttemptRef = useRef(false);
  const mountedRef = useRef(true);
  const autoSubmitTriggeredRef = useRef(false);
  const zeroCheckFailedRef = useRef(false);
  const announcedRef = useRef<{ fiveMin: boolean; oneMin: boolean }>({
    fiveMin: false,
    oneMin: false,
  });
  const idempotencyKeyRef = useRef<string>(
    createSubmitIdempotencyKey(initialAttempt.id),
  );

  const shownSetRef = useRef<Set<string>>(
    new Set(initialAttempt.questions.filter((q) => q.shown).map((q) => q.id)),
  );
  const shownPromisesRef = useRef<Map<string, Promise<void>>>(new Map());
  const saveSeqRef = useRef<Map<string, number>>(new Map());
  const saveQueuesRef = useRef<Map<string, Promise<void>>>(new Map());
  const saveStatesRef = useRef<Record<string, QuestionSaveState>>({});
  const confirmedMapRef = useRef<Record<string, string[]>>(
    buildConfirmedMap(initialAttempt),
  );
  const latestSelectionsRef = useRef<Map<string, string[]>>(
    buildSelectionMap(initialAttempt),
  );
  const pendingDraftsRef = useRef<
    Map<string, { ids: string[]; timer: ReturnType<typeof setTimeout> }>
  >(new Map());
  const activeQuestionIdRef = useRef<string | null>(null);
  const handleTimerZeroRef = useRef<() => Promise<void>>(async () => {});
  const flushAllPendingRef = useRef<() => void>(() => {});
  const reloadFromServerRef = useRef<() => Promise<AttemptView | null>>(
    async () => null,
  );

  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const submitButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const questionHeadingRef = useRef<HTMLDivElement | null>(null);

  const updateSaveState = useCallback(
    (questionId: string, nextState: QuestionSaveState) => {
      saveStatesRef.current = {
        ...saveStatesRef.current,
        [questionId]: nextState,
      };
      if (mountedRef.current) {
        setSaveStates((prev) => ({
          ...prev,
          [questionId]: nextState,
        }));
      }
    },
    [],
  );

  const sortedQuestions = useMemo(
    () => [...attempt.questions].sort((a, b) => a.index - b.index),
    [attempt.questions],
  );
  const activeQuestion: QuestionView | undefined = sortedQuestions[currentIndex];
  const totalQuestions = sortedQuestions.length;

  useEffect(() => {
    activeQuestionIdRef.current = activeQuestion?.id ?? null;
  }, [activeQuestion?.id]);

  const confirmedAnsweredCount = useMemo(
    () =>
      sortedQuestions.filter((q) => (confirmedMap[q.id] ?? []).length > 0).length,
    [sortedQuestions, confirmedMap],
  );

  const unsavedQuestions = useMemo(() => {
    const list: Array<{
      questionId: string;
      index: number;
      number: number;
      state: QuestionSaveState["state"] | "unconfirmed";
      message: string;
    }> = [];
    sortedQuestions.forEach((q, idx) => {
      const qSave = saveStates[q.id] ?? { state: "idle" as const };
      const confirmedIds = confirmedMap[q.id] ?? [];
      const localDiffers = !sameOptionIds(q.selected_option_ids, confirmedIds);

      if (qSave.state === "pending") {
        list.push({
          questionId: q.id,
          index: idx,
          number: idx + 1,
          state: "pending",
          message: "Not saved yet",
        });
      } else if (qSave.state === "saving") {
        list.push({
          questionId: q.id,
          index: idx,
          number: idx + 1,
          state: "saving",
          message: "Saving...",
        });
      } else if (qSave.state === "error") {
        list.push({
          questionId: q.id,
          index: idx,
          number: idx + 1,
          state: "error",
          message: qSave.message,
        });
      } else if (localDiffers) {
        list.push({
          questionId: q.id,
          index: idx,
          number: idx + 1,
          state: "unconfirmed",
          message: "Not confirmed on the server",
        });
      }
    });
    return list;
  }, [sortedQuestions, saveStates, confirmedMap]);

  const unansweredCount = totalQuestions - confirmedAnsweredCount;
  const progressPct =
    totalQuestions > 0
      ? Math.round((confirmedAnsweredCount / totalQuestions) * 100)
      : 0;

  const computeUnconfirmedQuestionNumbers = useCallback(
    (questions: QuestionView[]): number[] => {
      const numbers: number[] = [];
      [...questions]
        .sort((a, b) => a.index - b.index)
        .forEach((q, idx) => {
          const qSave = saveStatesRef.current[q.id];
          const confirmedIds = confirmedMapRef.current[q.id] ?? [];
          const latestIds = latestSelectionsRef.current.get(q.id) ?? q.selected_option_ids;
          if (
            pendingDraftsRef.current.has(q.id) ||
            qSave?.state === "pending" ||
            qSave?.state === "saving" ||
            qSave?.state === "error" ||
            !sameOptionIds(latestIds, confirmedIds)
          ) {
            numbers.push(idx + 1);
          }
        });
      return numbers;
    },
    [],
  );

  const syncFromServer = useCallback((serverAttempt: AttemptView) => {
    lastSyncPerfRef.current = performance.now();
    if (serverAttempt.status !== "in_progress") {
      deadlinePerfMsRef.current = null;
      zeroCheckFailedRef.current = false;
      if (mountedRef.current) {
        setRemainingMs(Math.max(0, serverAttempt.remaining_ms));
        setSyncError(null);
        setZeroCheckFailed(false);
        setAttempt(serverAttempt);
        setIsSubmitOpen(false);
      }
      return;
    }

    const nextRemaining = Math.max(0, serverAttempt.remaining_ms);
    deadlinePerfMsRef.current = performance.now() + nextRemaining;
    if (nextRemaining > 0) {
      autoSubmitTriggeredRef.current = false;
      zeroCheckFailedRef.current = false;
      if (mountedRef.current) {
        setZeroCheckFailed(false);
      }
    }

    const nextConfirmed: Record<string, string[]> = { ...confirmedMapRef.current };
    for (const serverQ of serverAttempt.questions) {
      if (serverQ.shown) {
        shownSetRef.current.add(serverQ.id);
      }
      const qSave = saveStatesRef.current[serverQ.id];
      const hasLocalUnsaved =
        pendingDraftsRef.current.has(serverQ.id) ||
        qSave?.state === "pending" ||
        qSave?.state === "saving" ||
        qSave?.state === "error";
      nextConfirmed[serverQ.id] = [...serverQ.selected_option_ids];
      if (!hasLocalUnsaved) {
        latestSelectionsRef.current.set(serverQ.id, [...serverQ.selected_option_ids]);
      }
    }
    confirmedMapRef.current = nextConfirmed;

    if (!mountedRef.current) return;
    setConfirmedMap(nextConfirmed);
    setRemainingMs(nextRemaining);
    setSyncError(null);
    setAttempt((prev) => {
      if (prev.id !== serverAttempt.id) {
        return serverAttempt;
      }
      return {
        ...serverAttempt,
        questions: serverAttempt.questions.map((serverQ) => {
          const prevQ = prev.questions.find((q) => q.id === serverQ.id);
          const qSave = saveStatesRef.current[serverQ.id];
          const hasLocalUnsaved =
            pendingDraftsRef.current.has(serverQ.id) ||
            qSave?.state === "pending" ||
            qSave?.state === "saving" ||
            qSave?.state === "error";
          if (hasLocalUnsaved && prevQ) {
            return {
              ...serverQ,
              selected_option_ids: prevQ.selected_option_ids,
              shown: prevQ.shown || serverQ.shown,
            };
          }
          return {
            ...serverQ,
            shown: (prevQ?.shown ?? false) || serverQ.shown,
          };
        }),
      };
    });
  }, []);

  // Anchor on mount and adopt fresh server attempt snapshots passed via props on the same attempt.id.
  useEffect(() => {
    if (lastAppliedInitialRef.current === initialAttempt) return;
    const isInitialMount = lastAppliedInitialRef.current === null;
    lastAppliedInitialRef.current = initialAttempt;
    if (isInitialMount) {
      lastSyncPerfRef.current = performance.now();
      deadlinePerfMsRef.current =
        initialAttempt.status === "in_progress"
          ? performance.now() + Math.max(0, initialAttempt.remaining_ms)
          : null;
      return;
    }
    syncFromServer(initialAttempt);
  }, [initialAttempt, syncFromServer]);

  const reloadAttemptFromServer = useCallback(async (): Promise<AttemptView | null> => {
    if (reloadingAttemptRef.current) return null;
    reloadingAttemptRef.current = true;
    if (mountedRef.current) {
      setIsSyncing(true);
    }
    try {
      const latest = await getAttempt(fetchWithAuth, attempt.id);
      syncFromServer(latest);
      return latest;
    } catch (err) {
      if (mountedRef.current) {
        setSyncError(
          err instanceof QuizApiError
            ? `Could not refresh attempt status: ${err.message} Your current answers remain on screen.`
            : "Could not refresh attempt status. Your current answers remain on screen.",
        );
      }
      return null;
    } finally {
      reloadingAttemptRef.current = false;
      if (mountedRef.current) {
        setIsSyncing(false);
      }
    }
  }, [attempt.id, fetchWithAuth, syncFromServer]);

  useEffect(() => {
    reloadFromServerRef.current = reloadAttemptFromServer;
  }, [reloadAttemptFromServer]);

  const executeSubmit = useCallback(
    async (isAuto: boolean) => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      setSubmitError(null);
      const unconfirmedNumbers = computeUnconfirmedQuestionNumbers(attempt.questions);
      try {
        const result = await submitAttempt(
          fetchWithAuth,
          attempt.id,
          idempotencyKeyRef.current,
        );
        if (!mountedRef.current) return;
        deadlinePerfMsRef.current = null;
        setUnconfirmedOnSubmit(unconfirmedNumbers);
        setAttempt((prev) => ({
          ...prev,
          status: result.status === "timed_out" ? "timed_out" : "submitted",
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
          setUnconfirmedOnSubmit(unconfirmedNumbers);
          await reloadAttemptFromServer();
          return;
        }
        const message =
          err instanceof QuizApiError
            ? err.message
            : "Unable to submit your attempt. Please try again.";
        if (mountedRef.current) {
          setSubmitError(
            isAuto
              ? `Time expired, but automatic submission failed: ${message}`
              : message,
          );
        }
      } finally {
        isSubmittingRef.current = false;
        if (mountedRef.current) {
          setIsSubmitting(false);
        }
      }
    },
    [attempt.id, attempt.questions, computeUnconfirmedQuestionNumbers, fetchWithAuth, reloadAttemptFromServer],
  );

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
          if (mountedRef.current) {
            setShownWarning(null);
            setAttempt((prev) => ({
              ...prev,
              questions: prev.questions.map((q) =>
                q.id === questionId ? { ...q, shown: true } : q,
              ),
            }));
          }
        })
        .catch(async (err) => {
          shownPromisesRef.current.delete(questionId);
          if (
            err instanceof QuizApiError &&
            (err.code === "time_over" || err.code === "attempt_finalized")
          ) {
            await reloadAttemptFromServer();
            throw err;
          }
          if (mountedRef.current) {
            setShownWarning(
              "Could not record question view time yet. Saving an answer will retry automatically.",
            );
          }
          throw err;
        });

      shownPromisesRef.current.set(questionId, promise);
      return promise;
    },
    [attempt.id, fetchWithAuth, reloadAttemptFromServer],
  );

  const persistAnswerNow = useCallback(
    (questionId: string, selectedOptionIds: string[]): Promise<void> => {
      const nextSeq = (saveSeqRef.current.get(questionId) ?? 0) + 1;
      saveSeqRef.current.set(questionId, nextSeq);
      latestSelectionsRef.current.set(questionId, [...selectedOptionIds]);

      if (mountedRef.current) {
        setAttempt((prev) => ({
          ...prev,
          questions: prev.questions.map((q) =>
            q.id === questionId
              ? { ...q, selected_option_ids: selectedOptionIds }
              : q,
          ),
        }));
      }
      updateSaveState(questionId, { state: "saving" });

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
              updateSaveState(questionId, {
                state: "error",
                message:
                  err instanceof QuizApiError
                    ? err.message
                    : "Could not register this question before saving. Please retry.",
                retryIds: selectedOptionIds,
              });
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
                  await reloadAttemptFromServer();
                  return;
                }
                if (saveSeqRef.current.get(questionId) === nextSeq) {
                  updateSaveState(questionId, {
                    state: "error",
                    message:
                      retryErr instanceof QuizApiError
                        ? retryErr.message
                        : "Failed to save your answer.",
                    retryIds: selectedOptionIds,
                  });
                }
                return;
              }
            } else if (
              err instanceof QuizApiError &&
              (err.code === "time_over" || err.code === "attempt_finalized")
            ) {
              await reloadAttemptFromServer();
              return;
            } else {
              if (saveSeqRef.current.get(questionId) === nextSeq) {
                updateSaveState(questionId, {
                  state: "error",
                  message:
                    err instanceof QuizApiError
                      ? err.message
                      : "Failed to save your answer.",
                  retryIds: selectedOptionIds,
                });
              }
              return;
            }
          }

          if (saveSeqRef.current.get(questionId) === nextSeq) {
            const nextConfirmed = {
              ...confirmedMapRef.current,
              [questionId]: [...selectedOptionIds],
            };
            confirmedMapRef.current = nextConfirmed;
            if (mountedRef.current) {
              setConfirmedMap(nextConfirmed);
            }
            updateSaveState(questionId, { state: "saved" });
          }
        });

      saveQueuesRef.current.set(questionId, current);
      return current;
    },
    [attempt.id, ensureQuestionShown, fetchWithAuth, reloadAttemptFromServer, updateSaveState],
  );

  const flushQuestion = useCallback(
    (questionId: string): Promise<void> | null => {
      const pending = pendingDraftsRef.current.get(questionId);
      if (!pending) return null;
      clearTimeout(pending.timer);
      pendingDraftsRef.current.delete(questionId);
      return persistAnswerNow(questionId, pending.ids);
    },
    [persistAnswerNow],
  );

  const flushAllPending = useCallback((): Promise<void>[] => {
    const promises: Promise<void>[] = [];
    for (const questionId of [...pendingDraftsRef.current.keys()]) {
      const promise = flushQuestion(questionId);
      if (promise) promises.push(promise);
    }
    return promises;
  }, [flushQuestion]);

  useEffect(() => {
    flushAllPendingRef.current = () => {
      flushAllPending();
    };
  }, [flushAllPending]);

  const retryAllFailed = useCallback((): Promise<void>[] => {
    const promises: Promise<void>[] = [];
    for (const [questionId, state] of Object.entries(saveStatesRef.current)) {
      if (state.state === "error") {
        promises.push(persistAnswerNow(questionId, state.retryIds));
      }
    }
    return promises;
  }, [persistAnswerNow]);

  const waitForInFlightSaves = useCallback(async (timeoutMs?: number) => {
    const active = [...saveQueuesRef.current.values()];
    if (active.length === 0) return;
    const allSettled = Promise.allSettled(active);
    if (timeoutMs === undefined) {
      await allSettled;
      return;
    }
    let timerId: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      allSettled,
      new Promise<void>((resolve) => {
        timerId = setTimeout(resolve, timeoutMs);
      }),
    ]);
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }, []);

  const handleTimerZero = useCallback(async () => {
    if (isCheckingZeroRef.current || isSubmittingRef.current) return;
    isCheckingZeroRef.current = true;
    zeroCheckFailedRef.current = false;
    if (mountedRef.current) {
      setZeroCheckFailed(false);
    }
    try {
      const latest = await getAttempt(fetchWithAuth, attempt.id);
      if (!mountedRef.current) return;
      if (latest.status !== "in_progress") {
        syncFromServer(latest);
        return;
      }
      if (latest.remaining_ms > 0) {
        syncFromServer(latest);
        return;
      }
      syncFromServer(latest);
      flushAllPending();
      await waitForInFlightSaves(AUTO_SUBMIT_SAVE_WAIT_MS);
      if (!mountedRef.current) return;
      await executeSubmit(true);
    } catch {
      // Keep autoSubmitTriggeredRef latched to avoid a 500 ms retry storm during outages.
      // Never assume time is over without hearing from the server.
      zeroCheckFailedRef.current = true;
      if (mountedRef.current) {
        setZeroCheckFailed(true);
        setSyncError(
          "Could not confirm remaining time with the server. Check your connection and retry.",
        );
      }
    } finally {
      isCheckingZeroRef.current = false;
    }
  }, [attempt.id, executeSubmit, fetchWithAuth, flushAllPending, syncFromServer, waitForInFlightSaves]);

  useEffect(() => {
    handleTimerZeroRef.current = handleTimerZero;
  }, [handleTimerZero]);

  // Cleanup timers on unmount.
  useEffect(() => {
    mountedRef.current = true;
    const pendingDrafts = pendingDraftsRef.current;
    return () => {
      mountedRef.current = false;
      for (const entry of pendingDrafts.values()) {
        clearTimeout(entry.timer);
      }
      pendingDrafts.clear();
    };
  }, []);

  // Tick countdown timer using monotonic performance.now() (immune to system clock jumps).
  useEffect(() => {
    if (attempt.status !== "in_progress") return;

    const tick = () => {
      if (deadlinePerfMsRef.current === null) return;
      const nextRemaining = Math.max(0, deadlinePerfMsRef.current - performance.now());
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
        void handleTimerZeroRef.current();
      }
    };

    const intervalId = setInterval(tick, 500);
    return () => clearInterval(intervalId);
  }, [attempt.status]);

  // Flush pending answers on hide, and reload fresh server state on resume/focus/online.
  useEffect(() => {
    if (attempt.status !== "in_progress") return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        wasPausedRef.current = true;
        flushAllPendingRef.current();
      } else if (document.visibilityState === "visible") {
        wasPausedRef.current = false;
        void reloadFromServerRef.current();
      }
    };

    const handlePageHide = () => {
      wasPausedRef.current = true;
      flushAllPendingRef.current();
    };

    const handlePageShow = () => {
      wasPausedRef.current = false;
      void reloadFromServerRef.current();
    };

    const handleBlur = () => {
      wasPausedRef.current = true;
    };

    const handleFocus = () => {
      if (
        wasPausedRef.current ||
        performance.now() - lastSyncPerfRef.current >= FOCUS_RELOAD_MIN_GAP_MS
      ) {
        wasPausedRef.current = false;
        void reloadFromServerRef.current();
      }
    };

    const handleOnline = () => {
      if (zeroCheckFailedRef.current) {
        void handleTimerZeroRef.current();
        return;
      }
      void reloadFromServerRef.current();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
    };
  }, [attempt.status]);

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

  const navigateToQuestion = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(totalQuestions - 1, nextIndex));
      const activeId = activeQuestionIdRef.current;
      if (activeId && clamped !== currentIndex) {
        flushQuestion(activeId);
      }
      setCurrentIndex(clamped);
      questionHeadingRef.current?.focus();
    },
    [currentIndex, flushQuestion, totalQuestions],
  );

  const handleOpenSubmitDialog = useCallback(async () => {
    setSubmitError(null);
    setAllowSubmitWithoutUnsaved(false);
    setIsSubmitOpen(true);

    const flushed = flushAllPending();
    const retried = retryAllFailed();
    if (flushed.length > 0 || retried.length > 0 || saveQueuesRef.current.size > 0) {
      setIsPreparingSubmit(true);
      try {
        await waitForInFlightSaves();
      } finally {
        if (mountedRef.current) {
          setIsPreparingSubmit(false);
        }
      }
    }
  }, [flushAllPending, retryAllFailed, waitForInFlightSaves]);

  const handleRetryUnsavedInDialog = useCallback(async () => {
    setSubmitError(null);
    const flushed = flushAllPending();
    const retried = retryAllFailed();
    if (flushed.length > 0 || retried.length > 0 || saveQueuesRef.current.size > 0) {
      setIsPreparingSubmit(true);
      try {
        await waitForInFlightSaves();
      } finally {
        if (mountedRef.current) {
          setIsPreparingSubmit(false);
        }
      }
    }
  }, [flushAllPending, retryAllFailed, waitForInFlightSaves]);

  const scheduleDebouncedSave = useCallback(
    (questionId: string, nextIds: string[]) => {
      const existing = pendingDraftsRef.current.get(questionId);
      if (existing) {
        clearTimeout(existing.timer);
        pendingDraftsRef.current.delete(questionId);
      }

      const confirmedIds = confirmedMapRef.current[questionId] ?? [];
      if (sameOptionIds(nextIds, confirmedIds)) {
        updateSaveState(
          questionId,
          confirmedIds.length > 0 ? { state: "saved" } : { state: "idle" },
        );
        return;
      }

      updateSaveState(questionId, { state: "pending", pendingIds: nextIds });
      const timer = setTimeout(() => {
        flushQuestion(questionId);
      }, SAVE_DEBOUNCE_MS);
      pendingDraftsRef.current.set(questionId, { ids: nextIds, timer });
    },
    [flushQuestion, updateSaveState],
  );

  function handleOptionChange(question: QuestionView, optionId: string) {
    if (attempt.status !== "in_progress" || isSubmitting) return;
    const currentIds =
      latestSelectionsRef.current.get(question.id) ?? question.selected_option_ids;
    let nextIds: string[];

    if (question.selection === "single") {
      nextIds = [optionId];
    } else {
      const exists = currentIds.includes(optionId);
      if (exists && currentIds.length === 1) {
        setLastSelectionHints((prev) => ({
          ...prev,
          [question.id]: "At least one option must stay selected for this question.",
        }));
        return;
      }
      nextIds = exists
        ? currentIds.filter((id) => id !== optionId)
        : [...currentIds, optionId];
      setLastSelectionHints((prev) => {
        if (!prev[question.id]) return prev;
        const copy = { ...prev };
        delete copy[question.id];
        return copy;
      });
    }

    latestSelectionsRef.current.set(question.id, nextIds);
    setAttempt((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === question.id ? { ...q, selected_option_ids: nextIds } : q,
      ),
    }));
    scheduleDebouncedSave(question.id, nextIds);
  }

  if (attempt.status !== "in_progress") {
    return (
      <AttemptResultView
        status={attempt.status}
        attemptNo={attempt.attempt_no}
        finishedAt={attempt.finished_at}
        result={attempt.result}
        unconfirmedQuestionNumbers={unconfirmedOnSubmit}
      />
    );
  }

  const isLowTime = remainingMs <= LOW_TIME_THRESHOLD_MS;
  const activeSaveState: QuestionSaveState = activeQuestion
    ? saveStates[activeQuestion.id] ?? { state: "idle" }
    : { state: "idle" };
  const activeHint = activeQuestion ? lastSelectionHints[activeQuestion.id] : undefined;
  const canConfirmSubmit =
    !isSubmitting &&
    !isPreparingSubmit &&
    (unsavedQuestions.length === 0 || allowSubmitWithoutUnsaved);

  return (
    <div className="space-y-6">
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
                {confirmedAnsweredCount} of {totalQuestions} saved
              </span>
            </div>
            <div
              className="h-[4px] w-full max-w-[260px] overflow-hidden rounded-[2px] bg-track"
              role="progressbar"
              aria-label="Quiz progress"
              aria-valuenow={confirmedAnsweredCount}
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
              onClick={() => void handleOpenSubmitDialog()}
              disabled={isSubmitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[6px] bg-accent px-4 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
            >
              <Send className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Submit quiz</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline warning when background reload fails while keeping quiz on screen */}
      {syncError && (
        <div
          role="alert"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>{syncError}</span>
          </div>
          <button
            type="button"
            onClick={() =>
              void (zeroCheckFailed ? handleTimerZero() : reloadAttemptFromServer())
            }
            disabled={isSyncing}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-error-border bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected disabled:cursor-not-allowed disabled:text-secondary"
          >
            <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>{isSyncing ? "Refreshing..." : "Retry sync"}</span>
          </button>
        </div>
      )}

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
            onClick={() => void handleTimerZero()}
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
                const isConfirmed = (confirmedMap[q.id] ?? []).length > 0;
                const qSave = saveStates[q.id];
                const hasError = qSave?.state === "error";
                const isPending = qSave?.state === "pending";

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => navigateToQuestion(idx)}
                    aria-current={isCurrent ? "step" : undefined}
                    aria-label={`Question ${idx + 1}${isCurrent ? ", current" : ""}${
                      isConfirmed ? ", saved" : ", not saved on server"
                    }${isPending ? ", not saved yet" : ""}${hasError ? ", save failed" : ""}`}
                    className={`relative flex h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-[6px] border px-2 text-[13px] font-medium transition-colors ${
                      isCurrent
                        ? "border-accent bg-accent text-white"
                        : hasError
                          ? "border-error-border bg-error-bg text-error-text"
                          : isPending
                            ? "border-warning bg-[#FFFBEB] text-warning"
                            : isConfirmed
                              ? "border-accent bg-selected text-ink hover:bg-track"
                              : "border-border-control bg-surface text-secondary hover:bg-selected hover:text-ink"
                    }`}
                  >
                    <span>{idx + 1}</span>
                    {isConfirmed && !hasError && !isPending && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    )}
                    {isPending && !hasError && (
                      <Clock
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
                ? "All questions saved on server"
                : `${unansweredCount} not saved on server`}
            </p>
          </div>
        </aside>

        {/* Active question card */}
        <section className="lg:col-span-9" ref={questionHeadingRef} tabIndex={-1}>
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
                  {activeSaveState.state === "pending" && (
                    <span className="inline-flex items-center gap-1.5 text-warning">
                      <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Not saved yet
                    </span>
                  )}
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
                            : "border-border-control bg-surface text-ink hover:bg-page"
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

              {activeHint && (
                <p
                  role="status"
                  aria-live="polite"
                  className="mt-3 text-[13px] text-secondary"
                >
                  {activeHint}
                </p>
              )}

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
                      void persistAnswerNow(activeQuestion.id, activeSaveState.retryIds)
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
                  onClick={() => navigateToQuestion(currentIndex - 1)}
                  disabled={currentIndex === 0}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-border-control bg-surface px-4 text-[13px] font-medium text-ink transition-colors hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  <span>Previous</span>
                </button>

                {currentIndex < totalQuestions - 1 ? (
                  <button
                    type="button"
                    onClick={() => navigateToQuestion(currentIndex + 1)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-accent px-4 text-[13px] font-medium text-white transition-colors hover:bg-accent-hover"
                  >
                    <span>Next</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleOpenSubmitDialog()}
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
            className="w-full max-w-[480px] rounded-[8px] border border-border bg-surface p-6"
          >
            <h2
              id="submit-dialog-title"
              className="text-[22px] font-semibold leading-tight text-ink"
            >
              Submit quiz?
            </h2>
            <p className="mt-2 text-[15px] leading-[1.5] text-secondary">
              You have {confirmedAnsweredCount} of {totalQuestions} answers saved on the
              server. Once submitted, you cannot change your answers.
            </p>

            {isPreparingSubmit && (
              <div className="mt-4 flex items-center gap-2 text-[13px] text-secondary">
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                <span>Saving pending answers before submission...</span>
              </div>
            )}

            {!isPreparingSubmit && unsavedQuestions.length > 0 && (
              <div
                role="alert"
                className="mt-4 space-y-3 rounded-[6px] border border-error-border bg-error-bg px-3.5 py-3 text-[13px] text-error-text"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span>
                    The following answers are not confirmed on the server:
                  </span>
                </div>
                <ul className="space-y-1.5 pl-6">
                  {unsavedQuestions.map((item) => (
                    <li
                      key={item.questionId}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        Question {item.number}: {item.message}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsSubmitOpen(false);
                          setCurrentIndex(item.index);
                          questionHeadingRef.current?.focus();
                        }}
                        className="min-h-[36px] text-[13px] font-medium underline underline-offset-4 hover:text-ink"
                      >
                        Go to question {item.number}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleRetryUnsavedInDialog()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-error-border bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected"
                  >
                    <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Retry unsaved answers</span>
                  </button>
                </div>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2 border-t border-error-border pt-2 text-[13px] font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={allowSubmitWithoutUnsaved}
                    onChange={(e) => setAllowSubmitWithoutUnsaved(e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-[#1F3A5F]"
                  />
                  <span>Submit without these answers</span>
                </label>
              </div>
            )}

            {unansweredCount > 0 && unsavedQuestions.length === 0 && !isPreparingSubmit && (
              <div className="mt-4 flex items-start gap-2 rounded-[6px] border border-warning/30 bg-[#FFFBEB] px-3 py-2.5 text-[13px] text-warning">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>
                  {unansweredCount}{" "}
                  {unansweredCount === 1 ? "question is" : "questions are"} still
                  unanswered.
                </span>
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
                className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-border-control bg-surface px-4 text-[13px] font-medium text-ink hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
              >
                Keep working
              </button>
              <button
                type="button"
                onClick={() => void executeSubmit(false)}
                disabled={!canConfirmSubmit}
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
