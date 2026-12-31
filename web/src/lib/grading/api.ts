import type { ProblemDetails } from "@/lib/auth/types";
import type {
  ReviewDecision,
  RiskDetailResult,
  RiskListFilter,
  RiskListPage,
  RiskSignal,
} from "./types";

export type GradingFetcher = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

const GRADING_BASE_PATH = "/api/grading";

export const OPAQUE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export class GradingApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly detail?: string;

  constructor(
    message: string,
    status: number,
    options?: { code?: string; detail?: string },
  ) {
    super(message);
    this.name = "GradingApiError";
    this.status = status;
    this.code = options?.code;
    this.detail = options?.detail;
  }
}

function mapGradingProblemMessage(
  status: number,
  problem?: ProblemDetails,
): string {
  switch (problem?.code) {
    case "forbidden":
      return "You do not have permission to perform this action.";
    case "not_found":
      return "This risk signal could not be found.";
    case "already_reviewed":
      return "This risk signal has already been reviewed. Reloading the recorded decision.";
    case "version_mismatch":
      return "This risk signal was updated elsewhere. Reloading the latest version.";
    case "if_match_required":
      return "A version precondition header is required to submit a review. Please reload and try again.";
    case "invalid_if_match":
      return "Invalid version header. Please reload the signal and try again.";
    case "idempotency_key_required":
      return "A valid submission key is required. Please try submitting again.";
    case "idempotency_key_reused":
      return "Submission key conflict. Please edit your comment or reload and try again.";
    case "invalid_decision":
      return "Decision must be either confirmed or dismissed.";
    case "invalid_comment":
      return "Please provide a reason between 1 and 2000 characters.";
    case "invalid_parameter":
      return problem.detail || "One or more filter values are invalid.";
    case "rate_limited":
      return "Too many requests. Please wait a moment and try again.";
    default:
      break;
  }

  if (status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (status === 403) {
    return "You do not have permission to access risk signals.";
  }
  if (status === 404) {
    return "This risk signal could not be found.";
  }
  if (status === 409) {
    return "This risk signal has already been reviewed.";
  }
  if (status === 412) {
    return "This risk signal changed. Please reload and try again.";
  }
  if (status === 429) {
    return "Too many requests. Please wait a moment and try again.";
  }
  if (status >= 500) {
    return "The grading service encountered an error. Please try again shortly.";
  }
  return (
    problem?.detail ||
    problem?.title ||
    "Unable to complete the grading request. Please try again."
  );
}

async function parseProblem(
  response: Response,
): Promise<ProblemDetails | undefined> {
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

async function requestGrading(
  fetcher: GradingFetcher,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  let response: Response;
  try {
    response = await fetcher(`${GRADING_BASE_PATH}${path}`, init);
  } catch {
    throw new GradingApiError(
      "Unable to reach the Examory grading service. Check your connection and try again.",
      0,
      { code: "network_error" },
    );
  }

  if (!response.ok) {
    const problem = await parseProblem(response);
    throw new GradingApiError(
      mapGradingProblemMessage(response.status, problem),
      response.status,
      { code: problem?.code, detail: problem?.detail },
    );
  }

  return response;
}

export function formatEtag(version: number): string {
  return `"v${version}"`;
}

export function createReviewIdempotencyKey(riskId: string): string {
  const raw =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `review:${riskId}:${crypto.randomUUID()}`
      : `review:${riskId}:${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  // Gateway/service require 8-128 chars matching [A-Za-z0-9_.:-].
  const sanitized = raw.replace(/[^A-Za-z0-9_.:-]/g, "");
  return sanitized.slice(0, 128);
}

export async function listRisks(
  fetcher: GradingFetcher,
  filter: RiskListFilter = {},
  options?: { signal?: AbortSignal },
): Promise<RiskListPage> {
  const params = new URLSearchParams();
  if (filter.status) {
    params.set("status", filter.status);
  }
  if (filter.courseId) {
    params.set("course_id", filter.courseId);
  }
  if (filter.quizId) {
    params.set("quiz_id", filter.quizId);
  }
  if (filter.limit !== undefined) {
    params.set("limit", String(filter.limit));
  }
  if (filter.cursor) {
    params.set("cursor", filter.cursor);
  }
  const query = params.toString();
  const response = await requestGrading(
    fetcher,
    `/v1/risks${query ? `?${query}` : ""}`,
    {
      method: "GET",
      signal: options?.signal,
      headers: {
        Accept: "application/json, application/problem+json",
      },
    },
  );
  return (await response.json()) as RiskListPage;
}

export async function getRisk(
  fetcher: GradingFetcher,
  riskId: string,
): Promise<RiskDetailResult> {
  const response = await requestGrading(
    fetcher,
    `/v1/risks/${encodeURIComponent(riskId)}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json, application/problem+json",
      },
    },
  );
  const risk = (await response.json()) as RiskSignal;
  const headerEtag = response.headers.get("etag");
  return {
    risk,
    etag: headerEtag?.trim() || formatEtag(risk.version),
  };
}

export async function submitRiskReview(
  fetcher: GradingFetcher,
  riskId: string,
  payload: { decision: ReviewDecision; comment: string },
  options: { ifMatch: string; idempotencyKey: string },
): Promise<RiskDetailResult> {
  const response = await requestGrading(
    fetcher,
    `/v1/risks/${encodeURIComponent(riskId)}/review`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, application/problem+json",
        "If-Match": options.ifMatch,
        "Idempotency-Key": options.idempotencyKey,
      },
      body: JSON.stringify(payload),
    },
  );
  const risk = (await response.json()) as RiskSignal;
  const headerEtag = response.headers.get("etag");
  return {
    risk,
    etag: headerEtag?.trim() || formatEtag(risk.version),
  };
}
