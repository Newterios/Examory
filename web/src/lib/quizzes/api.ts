import type { ProblemDetails } from "@/lib/auth/types";
import type {
  AnswerAck,
  AttemptResult,
  AttemptView,
  MarkShownResponse,
  QuizListPage,
  StudentQuiz,
  StudentQuizListItem,
} from "./types";

export type QuizFetcher = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

const QUIZZES_BASE_PATH = "/api/quizzes";

export class QuizApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly detail?: string;

  constructor(
    message: string,
    status: number,
    options?: { code?: string; detail?: string },
  ) {
    super(message);
    this.name = "QuizApiError";
    this.status = status;
    this.code = options?.code;
    this.detail = options?.detail;
  }
}

function mapQuizProblemMessage(status: number, problem?: ProblemDetails): string {
  switch (problem?.code) {
    case "no_group":
      return "Your account is not assigned to a student group yet. Contact your administrator.";
    case "forbidden":
      return "You do not have permission to perform this action.";
    case "not_found":
      return "This quiz or attempt could not be found.";
    case "quiz_not_open":
      return "This quiz is not open yet.";
    case "quiz_closed":
      return "This quiz is already closed.";
    case "max_attempts_reached":
      return "You have used all available attempts for this quiz.";
    case "attempt_in_progress":
      return "You already have an attempt in progress for this quiz.";
    case "attempt_finalized":
      return "This attempt has already been finalized.";
    case "time_over":
      return "Time for this attempt has expired.";
    case "question_not_shown":
      return "This question must be loaded before saving an answer.";
    case "idempotency_key_required":
      return "A valid submission key is required. Please try submitting again.";
    case "idempotency_key_reused":
      return "Submission key conflict. Please reload the page and try again.";
    case "rate_limited":
      return "Too many requests. Please wait a moment and try again.";
    default:
      break;
  }

  if (status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (status === 403) {
    return "You do not have permission to access this quiz.";
  }
  if (status === 404) {
    return "This quiz or attempt could not be found.";
  }
  if (status === 429) {
    return "Too many requests. Please wait a moment and try again.";
  }
  if (status >= 500) {
    return "The quiz service encountered an error. Please try again shortly.";
  }
  return (
    problem?.detail ||
    problem?.title ||
    "Unable to complete the quiz request. Please try again."
  );
}

async function parseProblem(response: Response): Promise<ProblemDetails | undefined> {
  const contentType = response.headers.get("content-type") ?? "";
  if (
    !contentType.includes("application/problem+json") &&
    !contentType.includes("application/json")
  ) {
    return undefined;
  }
  try {
    return (await response.json()) as ProblemDetails;
  } catch {
    return undefined;
  }
}

async function requestJson<T>(
  fetcher: QuizFetcher,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(`${QUIZZES_BASE_PATH}${path}`, init);
  } catch {
    throw new QuizApiError(
      "Unable to reach the Examory quiz service. Check your connection and try again.",
      0,
      { code: "network_error" },
    );
  }

  if (!response.ok) {
    const problem = await parseProblem(response);
    throw new QuizApiError(
      mapQuizProblemMessage(response.status, problem),
      response.status,
      { code: problem?.code, detail: problem?.detail },
    );
  }

  return (await response.json()) as T;
}

export function createSubmitIdempotencyKey(attemptId: string): string {
  const raw =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `submit:${attemptId}:${crypto.randomUUID()}`
      : `submit:${attemptId}:${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  // Gateway/service require 8-128 chars matching [A-Za-z0-9_.:-].
  const sanitized = raw.replace(/[^A-Za-z0-9_.:-]/g, "");
  return sanitized.slice(0, 128);
}

export function listQuizzes(
  fetcher: QuizFetcher,
  options?: { limit?: number; cursor?: string },
): Promise<QuizListPage> {
  const params = new URLSearchParams();
  if (options?.limit !== undefined) {
    params.set("limit", String(options.limit));
  }
  if (options?.cursor) {
    params.set("cursor", options.cursor);
  }
  const query = params.toString();
  return requestJson<QuizListPage>(
    fetcher,
    `/v1/quizzes${query ? `?${query}` : ""}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json, application/problem+json",
      },
    },
  );
}

export interface ListAllQuizzesResult {
  items: StudentQuizListItem[];
  serverTime: string | null;
  truncated: boolean;
  error: QuizApiError | null;
}

export async function listAllQuizzes(
  fetcher: QuizFetcher,
  options?: { pageSize?: number; maxPages?: number; maxItems?: number },
): Promise<ListAllQuizzesResult> {
  const pageSize = options?.pageSize ?? 20;
  const maxPages = options?.maxPages ?? 20;
  const maxItems = options?.maxItems ?? 1000;

  const items: StudentQuizListItem[] = [];
  const seenIds = new Set<string>();
  const seenCursors = new Set<string>();
  let cursor: string | undefined;
  let serverTime: string | null = null;
  let pages = 0;

  while (pages < maxPages && items.length < maxItems) {
    let page: QuizListPage;
    try {
      page = await listQuizzes(fetcher, { limit: pageSize, cursor });
    } catch (err) {
      const error =
        err instanceof QuizApiError
          ? err
          : new QuizApiError(
              "Unable to load all assigned quizzes. Please try again.",
              0,
              { code: "network_error" },
            );
      return { items, serverTime, truncated: false, error };
    }

    pages += 1;
    if (page.server_time) {
      serverTime = page.server_time;
    }

    for (const item of page.items) {
      if (seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      items.push(item);
      if (items.length >= maxItems) {
        return {
          items,
          serverTime,
          truncated: Boolean(page.next_cursor),
          error: null,
        };
      }
    }

    if (!page.next_cursor || page.items.length === 0) {
      return { items, serverTime, truncated: false, error: null };
    }
    if (seenCursors.has(page.next_cursor)) {
      return { items, serverTime, truncated: true, error: null };
    }
    seenCursors.add(page.next_cursor);
    cursor = page.next_cursor;
  }

  return { items, serverTime, truncated: true, error: null };
}

export function getStudentQuiz(
  fetcher: QuizFetcher,
  quizId: string,
): Promise<StudentQuiz> {
  return requestJson<StudentQuiz>(
    fetcher,
    `/v1/quizzes/${encodeURIComponent(quizId)}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json, application/problem+json",
      },
    },
  );
}

export function startAttempt(
  fetcher: QuizFetcher,
  quizId: string,
): Promise<AttemptView> {
  return requestJson<AttemptView>(
    fetcher,
    `/v1/quizzes/${encodeURIComponent(quizId)}/attempts`,
    {
      method: "POST",
      headers: {
        Accept: "application/json, application/problem+json",
      },
    },
  );
}

export function getAttempt(
  fetcher: QuizFetcher,
  attemptId: string,
): Promise<AttemptView> {
  return requestJson<AttemptView>(
    fetcher,
    `/v1/attempts/${encodeURIComponent(attemptId)}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json, application/problem+json",
      },
    },
  );
}

export function markQuestionShown(
  fetcher: QuizFetcher,
  attemptId: string,
  questionId: string,
): Promise<MarkShownResponse> {
  return requestJson<MarkShownResponse>(
    fetcher,
    `/v1/attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}/shown`,
    {
      method: "POST",
      headers: {
        Accept: "application/json, application/problem+json",
      },
    },
  );
}

export function saveAnswer(
  fetcher: QuizFetcher,
  attemptId: string,
  questionId: string,
  selectedOptionIds: string[],
): Promise<AnswerAck> {
  return requestJson<AnswerAck>(
    fetcher,
    `/v1/attempts/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(questionId)}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, application/problem+json",
      },
      body: JSON.stringify({ selected_option_ids: selectedOptionIds }),
    },
  );
}

export function submitAttempt(
  fetcher: QuizFetcher,
  attemptId: string,
  idempotencyKey: string,
): Promise<AttemptResult> {
  return requestJson<AttemptResult>(
    fetcher,
    `/v1/attempts/${encodeURIComponent(attemptId)}/submit`,
    {
      method: "POST",
      headers: {
        Accept: "application/json, application/problem+json",
        "Idempotency-Key": idempotencyKey,
      },
    },
  );
}
