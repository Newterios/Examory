import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as authApi from "../api";
import { AuthApiError, login, logout, refreshSession } from "../api";
import type { AuthSession } from "../types";

const sampleSession: AuthSession = {
  access_token: "access-123",
  token_type: "Bearer",
  expires_in: 600,
  user: {
    id: "01950000-0000-7000-8000-000000000001",
    email: "student@astanait.edu.kz",
    display_name: "Test Student",
    role: "student",
    status: "active",
    group_id: "group-1",
    created_at: "2026-12-01T00:00:00Z",
  },
};

function problemResponse(
  status: number,
  code: string,
  title = "Error",
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(
    JSON.stringify({
      type: `urn:examory:problem:${code}`,
      title,
      status,
      code,
    }),
    {
      status,
      headers: {
        "Content-Type": "application/problem+json",
        ...extraHeaders,
      },
    },
  );
}

function createLockManagerMock() {
  const queues = new Map<string, Promise<void>>();
  const request = vi.fn(
    async <T,>(name: string, callback: () => Promise<T>): Promise<T> => {
      const previous = queues.get(name) ?? Promise.resolve();
      let release!: () => void;
      const current = new Promise<void>((resolve) => {
        release = resolve;
      });
      queues.set(name, current);
      await previous;
      try {
        return await callback();
      } finally {
        release();
      }
    },
  );
  return { request };
}

describe("auth api", () => {
  const originalLocks = Object.getOwnPropertyDescriptor(navigator, "locks");

  beforeEach(() => {
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalLocks) {
      Object.defineProperty(navigator, "locks", originalLocks);
    } else {
      Reflect.deleteProperty(navigator, "locks");
    }
  });

  it("does not export unused getMe helper", () => {
    expect("getMe" in authApi).toBe(false);
  });

  it("sends login request with credentials and returns session", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(sampleSession), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await login({
      email: "student@astanait.edu.kz",
      password: "secret",
    });

    expect(result).toEqual(sampleSession);
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/auth/v1/auth/login",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({
          email: "student@astanait.edu.kz",
          password: "secret",
        }),
      }),
    );
  });

  it.each([
    [401, "invalid_credentials", "Incorrect email or password."],
    [
      429,
      "account_locked",
      "Too many failed sign-in attempts. Your account is temporarily locked; please try again later.",
    ],
    [429, "rate_limited", "Too many requests. Please wait a moment and try again."],
  ])("maps RFC 9457 %i %s error to user message", async (status, code, expected) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(problemResponse(status, code));

    await expect(
      login({ email: "student@astanait.edu.kz", password: "wrong" }),
    ).rejects.toMatchObject({
      name: "AuthApiError",
      status,
      code,
      message: expected,
    });
  });

  it("maps network failure to AuthApiError with status 0", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(
      login({ email: "student@astanait.edu.kz", password: "secret" }),
    ).rejects.toBeInstanceOf(AuthApiError);
  });

  it("treats 204 and 401 logout responses as confirmed sign-out", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(problemResponse(401, "invalid_session"));

    await expect(logout()).resolves.toBeUndefined();
    await expect(logout()).resolves.toBeUndefined();

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/auth/v1/auth/logout",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      }),
    );
  });

  it("rejects logout on non-204 non-401 responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      problemResponse(503, "service_unavailable"),
    );

    await expect(logout()).rejects.toMatchObject({
      name: "AuthApiError",
      status: 503,
    });
  });

  it("parses Retry-After seconds and HTTP-date headers on refresh failure", async () => {
    vi.useFakeTimers();
    const now = new Date("2026-12-30T12:00:00Z");
    vi.setSystemTime(now);

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        problemResponse(429, "rate_limited", "Too Many Requests", {
          "Retry-After": "7",
        }),
      )
      .mockResolvedValueOnce(
        problemResponse(429, "rate_limited", "Too Many Requests", {
          "Retry-After": new Date(now.getTime() + 12_000).toUTCString(),
        }),
      );

    await expect(refreshSession()).rejects.toMatchObject({
      name: "AuthApiError",
      status: 429,
      retryAfterMs: 7_000,
    });

    await expect(refreshSession()).rejects.toMatchObject({
      name: "AuthApiError",
      status: 429,
      retryAfterMs: 12_000,
    });
  });

  it("deduplicates concurrent refreshSession calls into one network request", async () => {
    const locksMock = createLockManagerMock();
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: locksMock,
    });

    let resolveFetch!: (value: Response) => void;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const p1 = refreshSession();
    const p2 = refreshSession();
    const p3 = refreshSession();

    await Promise.resolve();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    resolveFetch(
      new Response(JSON.stringify(sampleSession), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const [s1, s2, s3] = await Promise.all([p1, p2, p3]);
    expect(s1).toEqual(sampleSession);
    expect(s2).toEqual(sampleSession);
    expect(s3).toEqual(sampleSession);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(locksMock.request).toHaveBeenCalledTimes(1);
    expect(locksMock.request).toHaveBeenCalledWith(
      "examory-refresh",
      expect.any(Function),
    );
  });

  it("serializes two independent module instances via navigator.locks with rotating cookies", async () => {
    const locksMock = createLockManagerMock();
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: locksMock,
    });

    let activeCookie = "refresh-0";
    let reused = false;
    let rotation = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      const sentCookie = activeCookie;
      await new Promise((resolve) => setTimeout(resolve, 15));
      if (sentCookie !== activeCookie) {
        reused = true;
        return problemResponse(401, "invalid_session");
      }
      rotation += 1;
      activeCookie = `refresh-${rotation}`;
      return new Response(
        JSON.stringify({
          ...sampleSession,
          access_token: `access-${rotation}`,
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    });

    vi.resetModules();
    const tabA = await import("../api");
    vi.resetModules();
    const tabB = await import("../api");

    const [sA, sB] = await Promise.all([tabA.refreshSession(), tabB.refreshSession()]);
    expect(reused).toBe(false);
    expect([sA.access_token, sB.access_token]).toEqual(["access-1", "access-2"]);
    expect(locksMock.request).toHaveBeenCalledTimes(2);
    expect(locksMock.request).toHaveBeenNthCalledWith(
      1,
      "examory-refresh",
      expect.any(Function),
    );
    expect(locksMock.request).toHaveBeenNthCalledWith(
      2,
      "examory-refresh",
      expect.any(Function),
    );
  });

  it("falls back to single-tab refresh and logs warning when navigator.locks is unavailable", async () => {
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: undefined,
    });
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(sampleSession), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const session = await refreshSession();
    expect(session).toEqual(sampleSession);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0]?.[0]).toMatch(/locks/i);
  });
});
