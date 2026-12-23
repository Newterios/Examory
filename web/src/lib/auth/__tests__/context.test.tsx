import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "../context";
import type { AuthSession } from "../types";

const initialSession: AuthSession = {
  access_token: "token-initial",
  token_type: "Bearer",
  expires_in: 600,
  user: {
    id: "01950000-0000-7000-8000-000000000001",
    email: "student@astanait.edu.kz",
    display_name: "Test Student",
    role: "student",
    status: "active",
    group_id: null,
    created_at: "2026-12-01T00:00:00Z",
  },
};

const refreshedSession: AuthSession = {
  ...initialSession,
  access_token: "token-refreshed",
};

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

describe("AuthProvider fetchWithAuth", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retries once on 401 after refreshing the session", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      // 1. Initial mount bootstrap refresh
      .mockResolvedValueOnce(
        new Response(JSON.stringify(initialSession), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      // 2. First protected call returns 401
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      // 3. Refresh succeeds with new token
      .mockResolvedValueOnce(
        new Response(JSON.stringify(refreshedSession), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      // 4. Retried protected call succeeds
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isInitializing).toBe(false));
    expect(result.current.accessToken).toBe("token-initial");

    let response!: Response;
    await act(async () => {
      response = await result.current.fetchWithAuth("/api/quizzes/v1/quizzes");
    });

    expect(response.status).toBe(200);
    expect(result.current.accessToken).toBe("token-refreshed");

    const retryInit = fetchSpy.mock.calls[3]?.[1];
    expect(new Headers(retryInit?.headers).get("Authorization")).toBe(
      "Bearer token-refreshed",
    );
  });

  it("deduplicates concurrent 401 refreshes into a single refresh request", async () => {
    let resolveRefresh!: (value: Response) => void;

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const authHeader = new Headers(init?.headers).get("Authorization");

      if (url === "/api/auth/v1/auth/refresh") {
        // First refresh is bootstrap on mount
        if (fetchSpy.mock.calls.filter(([u]) => u === "/api/auth/v1/auth/refresh").length === 1) {
          return Promise.resolve(
            new Response(JSON.stringify(initialSession), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }),
          );
        }
        return new Promise<Response>((resolve) => {
          resolveRefresh = resolve;
        });
      }

      if (authHeader === "Bearer token-initial") {
        return Promise.resolve(new Response(null, { status: 401 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isInitializing).toBe(false));

    let responses!: Response[];
    await act(async () => {
      const calls = Promise.all([
        result.current.fetchWithAuth("/api/quizzes/v1/quizzes"),
        result.current.fetchWithAuth("/api/grading/v1/risks"),
      ]);
      await waitFor(() => expect(resolveRefresh).toBeTypeOf("function"));
      resolveRefresh(
        new Response(JSON.stringify(refreshedSession), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      responses = await calls;
    });

    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    const refreshCalls = fetchSpy.mock.calls.filter(
      ([u]) => u === "/api/auth/v1/auth/refresh",
    );
    // 1 bootstrap + 1 shared refresh for both concurrent 401s
    expect(refreshCalls).toHaveLength(2);
  });

  it("clears session when refresh fails after a 401", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify(initialSession), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isInitializing).toBe(false));
    expect(result.current.user).not.toBeNull();

    let response!: Response;
    await act(async () => {
      response = await result.current.fetchWithAuth("/api/quizzes/v1/quizzes");
    });

    expect(response.status).toBe(401);
    expect(result.current.user).toBeNull();
    expect(result.current.accessToken).toBeNull();
  });
});
