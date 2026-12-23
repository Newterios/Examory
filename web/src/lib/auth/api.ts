import type {
  AuthSession,
  AuthUser,
  LoginRequest,
  ProblemDetails,
} from "./types";

const AUTH_BASE_PATH = "/api/auth";

// Single-flight guard: services/auth has no grace window for concurrent refreshes,
// so parallel callers must share one in-flight /v1/auth/refresh request.
let inflightRefresh: Promise<AuthSession> | null = null;

export class AuthApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly detail?: string;

  constructor(
    message: string,
    status: number,
    options?: { code?: string; detail?: string },
  ) {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
    this.code = options?.code;
    this.detail = options?.detail;
  }
}

function mapProblemMessage(status: number, problem?: ProblemDetails): string {
  switch (problem?.code) {
    case "invalid_credentials":
      return "Incorrect email or password.";
    case "account_locked":
      return "Too many failed sign-in attempts. Your account is temporarily locked; please try again later.";
    case "rate_limited":
      return "Too many requests. Please wait a moment and try again.";
    default:
      break;
  }

  if (status === 401) {
    return "Incorrect email or password.";
  }
  if (status === 429) {
    return "Too many requests. Please wait a moment and try again.";
  }
  if (status >= 500) {
    return "The authentication service encountered an error. Please try again shortly.";
  }
  return (
    problem?.detail ||
    problem?.title ||
    "Unable to complete the request. Please try again."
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

async function authFetch(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${AUTH_BASE_PATH}${path}`, init);
  } catch {
    throw new AuthApiError(
      "Unable to reach the Examory authentication service. Check that the API gateway is running.",
      0,
      { code: "network_error" },
    );
  }
}

export async function login(payload: LoginRequest): Promise<AuthSession> {
  const response = await authFetch("/v1/auth/login", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, application/problem+json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const problem = await parseProblem(response);
    throw new AuthApiError(mapProblemMessage(response.status, problem), response.status, {
      code: problem?.code,
      detail: problem?.detail,
    });
  }

  return (await response.json()) as AuthSession;
}

export function refreshSession(): Promise<AuthSession> {
  if (inflightRefresh) {
    return inflightRefresh;
  }

  const request = (async () => {
    const response = await authFetch("/v1/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json, application/problem+json",
      },
    });

    if (!response.ok) {
      const problem = await parseProblem(response);
      throw new AuthApiError(mapProblemMessage(response.status, problem), response.status, {
        code: problem?.code,
        detail: problem?.detail,
      });
    }

    return (await response.json()) as AuthSession;
  })().finally(() => {
    inflightRefresh = null;
  });

  inflightRefresh = request;
  return request;
}

export async function logout(): Promise<void> {
  const response = await authFetch("/v1/auth/logout", {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/problem+json",
    },
  });

  if (!response.ok && response.status !== 204) {
    const problem = await parseProblem(response);
    throw new AuthApiError(mapProblemMessage(response.status, problem), response.status, {
      code: problem?.code,
      detail: problem?.detail,
    });
  }
}

export async function getMe(accessToken: string): Promise<AuthUser> {
  const response = await authFetch("/v1/me", {
    method: "GET",
    credentials: "include",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json, application/problem+json",
    },
  });

  if (!response.ok) {
    const problem = await parseProblem(response);
    throw new AuthApiError(mapProblemMessage(response.status, problem), response.status, {
      code: problem?.code,
      detail: problem?.detail,
    });
  }

  return (await response.json()) as AuthUser;
}
