import { afterEach, describe, expect, it, vi } from "vitest";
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

function problemResponse(status: number, code: string, title = "Error"): Response {
  return new Response(
    JSON.stringify({
      type: `urn:examory:problem:${code}`,
      title,
      status,
      code,
    }),
    {
      status,
      headers: { "Content-Type": "application/problem+json" },
    },
  );
}

describe("auth api", () => {
  afterEach(() => {
    vi.restoreAllMocks();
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

  it("treats 204 logout as success", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(logout()).resolves.toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/auth/v1/auth/logout",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      }),
    );
  });

  it("deduplicates concurrent refreshSession calls into one network request", async () => {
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
  });
});
