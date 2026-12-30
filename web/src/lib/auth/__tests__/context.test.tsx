import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "../context";
import { authNavigation } from "../navigation";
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
  user: {
    ...initialSession.user,
    created_at: "2026-12-02T00:00:00Z",
  },
};

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  });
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

class MockBroadcastChannel {
  static channels = new Map<string, Set<MockBroadcastChannel>>();
  static sentMessages: Array<{ name: string; data: unknown }> = [];

  readonly name: string;
  onmessage: ((event: MessageEvent) => void) | null = null;
  private listeners = new Set<(event: MessageEvent) => void>();

  constructor(name: string) {
    this.name = name;
    const set = MockBroadcastChannel.channels.get(name) ?? new Set();
    set.add(this);
    MockBroadcastChannel.channels.set(name, set);
  }

  postMessage(data: unknown) {
    MockBroadcastChannel.sentMessages.push({ name: this.name, data });
    const peers = MockBroadcastChannel.channels.get(this.name);
    if (!peers) return;
    for (const peer of peers) {
      if (peer === this) continue;
      const event = new MessageEvent("message", { data });
      peer.onmessage?.(event);
      for (const listener of peer.listeners) {
        listener(event);
      }
    }
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    if (type !== "message") return;
    if (typeof listener === "function") {
      this.listeners.add(listener as (event: MessageEvent) => void);
    }
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    if (type !== "message") return;
    if (typeof listener === "function") {
      this.listeners.delete(listener as (event: MessageEvent) => void);
    }
  }

  close() {
    MockBroadcastChannel.channels.get(this.name)?.delete(this);
  }

  static reset() {
    MockBroadcastChannel.channels.clear();
    MockBroadcastChannel.sentMessages = [];
  }
}

describe("AuthProvider", () => {
  const originalLocks = Object.getOwnPropertyDescriptor(navigator, "locks");
  const originalBroadcastChannel = globalThis.BroadcastChannel;

  beforeEach(() => {
    vi.useRealTimers();
    MockBroadcastChannel.reset();
    Object.defineProperty(globalThis, "BroadcastChannel", {
      configurable: true,
      writable: true,
      value: MockBroadcastChannel,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    MockBroadcastChannel.reset();
    if (originalLocks) {
      Object.defineProperty(navigator, "locks", originalLocks);
    } else {
      Reflect.deleteProperty(navigator, "locks");
    }
    Object.defineProperty(globalThis, "BroadcastChannel", {
      configurable: true,
      writable: true,
      value: originalBroadcastChannel,
    });
  });

  it("retries once on 401 after refreshing the session", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse(initialSession))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(jsonResponse(refreshedSession))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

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
        if (fetchSpy.mock.calls.filter(([u]) => u === "/api/auth/v1/auth/refresh").length === 1) {
          return Promise.resolve(jsonResponse(initialSession));
        }
        return new Promise<Response>((resolve) => {
          resolveRefresh = resolve;
        });
      }

      if (authHeader === "Bearer token-initial") {
        return Promise.resolve(new Response(null, { status: 401 }));
      }
      return Promise.resolve(jsonResponse({ ok: true }));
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
      resolveRefresh(jsonResponse(refreshedSession));
      responses = await calls;
    });

    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    const refreshCalls = fetchSpy.mock.calls.filter(
      ([u]) => u === "/api/auth/v1/auth/refresh",
    );
    expect(refreshCalls).toHaveLength(2);
  });

  it("clears session when refresh returns 401 after a 401 response", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse(initialSession))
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

  it("keeps signed-in user on background 503 and retries with exponential backoff", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      // 1. Bootstrap succeeds
      .mockResolvedValueOnce(jsonResponse(initialSession))
      // 2. First background refresh fails 503
      .mockResolvedValueOnce(
        jsonResponse({ code: "unavailable", status: 503, title: "Unavailable" }, 503),
      )
      // 3. First backoff retry fails with network error
      .mockRejectedValueOnce(new TypeError("Network down"))
      // 4. Second backoff retry succeeds
      .mockResolvedValueOnce(jsonResponse(refreshedSession));

    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.isInitializing).toBe(false);
    expect(result.current.user?.id).toBe(initialSession.user.id);

    // Trigger proactive refresh (600 - 60 = 540s)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(540_000);
    });
    expect(result.current.user?.id).toBe(initialSession.user.id);
    expect(result.current.accessToken).toBe("token-initial");
    expect(result.current.connectionError).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // First backoff delay: 2s
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_999);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(result.current.user?.id).toBe(initialSession.user.id);
    expect(result.current.connectionError).toBeTruthy();

    // Second backoff delay: 4s
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_999);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    expect(result.current.accessToken).toBe("token-refreshed");
    expect(result.current.connectionError).toBeNull();
  });

  it("keeps signed-in user on 429 and honours Retry-After header", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse(initialSession))
      .mockResolvedValueOnce(
        jsonResponse({ code: "rate_limited", status: 429, title: "Too Many Requests" }, 429, {
          "Retry-After": "9",
        }),
      )
      .mockResolvedValueOnce(jsonResponse(refreshedSession));

    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.user?.id).toBe(initialSession.user.id);
    expect(result.current.accessToken).toBe("token-initial");
    expect(result.current.connectionError).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8_999);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(result.current.accessToken).toBe("token-refreshed");
    expect(result.current.connectionError).toBeNull();
  });

  it.each([
    ["network error", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["429", () => Promise.resolve(jsonResponse({ code: "rate_limited" }, 429))],
    ["503", () => Promise.resolve(jsonResponse({ code: "unavailable" }, 503))],
  ])("exposes bootstrapError on initial %s and recovers with retrySession", async (_, failFactory) => {
    vi.spyOn(globalThis, "fetch")
      .mockImplementationOnce(failFactory)
      .mockResolvedValueOnce(jsonResponse(initialSession));

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isInitializing).toBe(false));

    expect(result.current.bootstrapError).toMatch(/cannot reach the server/i);
    expect(result.current.user).toBeNull();

    await act(async () => {
      await result.current.retrySession();
    });

    expect(result.current.bootstrapError).toBeNull();
    expect(result.current.user?.id).toBe(initialSession.user.id);
    expect(result.current.accessToken).toBe("token-initial");
  });

  it("causes at most one refresh against an always-401 service during cooldown", async () => {
    vi.useFakeTimers();
    let refreshCount = 0;
    let protectedCount = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/auth/v1/auth/refresh") {
        refreshCount += 1;
        return jsonResponse({
          ...initialSession,
          access_token: `token-${refreshCount}`,
        });
      }
      protectedCount += 1;
      return new Response(null, { status: 401 });
    });

    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(refreshCount).toBe(1);

    const responses: Response[] = [];
    await act(async () => {
      responses.push(await result.current.fetchWithAuth("/api/quizzes/v1/quizzes"));
      responses.push(await result.current.fetchWithAuth("/api/quizzes/v1/quizzes"));
      responses.push(await result.current.fetchWithAuth("/api/grading/v1/risks"));
    });

    expect(responses.map((r) => r.status)).toEqual([401, 401, 401]);
    // 1 bootstrap + at most 1 refresh for the always-401 service
    expect(refreshCount).toBe(2);
    // Call 1 sends token + retries once after refresh (2); calls 2 and 3 send once each (2)
    expect(protectedCount).toBe(4);
    expect(result.current.user?.id).toBe(initialSession.user.id);
  });

  it("preserves exact user object reference when identity fields are unchanged", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse(initialSession))
      .mockResolvedValueOnce(jsonResponse(refreshedSession))
      .mockResolvedValueOnce(
        jsonResponse({
          ...refreshedSession,
          access_token: "token-3",
          user: {
            ...refreshedSession.user,
            display_name: "Renamed Student",
          },
        }),
      );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isInitializing).toBe(false));
    const firstUserRef = result.current.user;
    expect(firstUserRef).not.toBeNull();

    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.accessToken).toBe("token-refreshed");
    expect(result.current.user).toBe(firstUserRef);

    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.user).not.toBe(firstUserRef);
    expect(result.current.user?.display_name).toBe("Renamed Student");
  });

  it("keeps two tabs signed in when refreshing simultaneously with rotating cookies", async () => {
    const locksMock = createLockManagerMock();
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: locksMock,
    });

    let activeCookie = "cookie-0";
    let reused = false;
    let rotation = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      const sent = activeCookie;
      await new Promise((resolve) => setTimeout(resolve, 10));
      if (sent !== activeCookie) {
        reused = true;
        return new Response(null, { status: 401 });
      }
      rotation += 1;
      activeCookie = `cookie-${rotation}`;
      return jsonResponse({
        ...initialSession,
        access_token: `access-${rotation}`,
      });
    });

    vi.resetModules();
    const tabAModule = await import("../context");
    vi.resetModules();
    const tabBModule = await import("../context");

    const wrapperA = ({ children }: { children: ReactNode }) => (
      <tabAModule.AuthProvider>{children}</tabAModule.AuthProvider>
    );
    const wrapperB = ({ children }: { children: ReactNode }) => (
      <tabBModule.AuthProvider>{children}</tabBModule.AuthProvider>
    );

    const tabA = renderHook(() => tabAModule.useAuth(), { wrapper: wrapperA });
    const tabB = renderHook(() => tabBModule.useAuth(), { wrapper: wrapperB });

    await waitFor(() => {
      expect(tabA.result.current.isInitializing).toBe(false);
      expect(tabB.result.current.isInitializing).toBe(false);
    });

    await act(async () => {
      await Promise.all([tabA.result.current.refresh(), tabB.result.current.refresh()]);
    });

    expect(reused).toBe(false);
    expect(tabA.result.current.user?.id).toBe(initialSession.user.id);
    expect(tabB.result.current.user?.id).toBe(initialSession.user.id);
  });

  it("keeps user signed in and does not broadcast when logout fails", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse(initialSession))
      .mockResolvedValueOnce(jsonResponse({ code: "unavailable" }, 503));

    const tabA = renderHook(() => useAuth(), { wrapper });
    const tabB = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(tabA.result.current.isInitializing).toBe(false);
      expect(tabB.result.current.isInitializing).toBe(false);
    });

    await act(async () => {
      await expect(tabA.result.current.signOut()).rejects.toMatchObject({ status: 503 });
    });

    expect(tabA.result.current.user?.id).toBe(initialSession.user.id);
    expect(tabB.result.current.user?.id).toBe(initialSession.user.id);
    expect(MockBroadcastChannel.sentMessages).toHaveLength(0);
  });

  it("broadcasts token-free signed_out on confirmed logout and reloads /login in the other tab", async () => {
    const locationReplaceSpy = vi
      .spyOn(authNavigation, "replaceLocation")
      .mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse(initialSession))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const tabA = renderHook(() => useAuth(), { wrapper });
    const tabB = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(tabA.result.current.isInitializing).toBe(false);
      expect(tabB.result.current.isInitializing).toBe(false);
    });

    await act(async () => {
      await tabA.result.current.signOut();
    });

    expect(tabA.result.current.user).toBeNull();
    expect(tabA.result.current.accessToken).toBeNull();
    expect(tabB.result.current.user).toBeNull();
    expect(tabB.result.current.accessToken).toBeNull();
    expect(locationReplaceSpy).toHaveBeenCalledWith("/login");

    expect(MockBroadcastChannel.sentMessages).toEqual([
      { name: "examory-auth", data: { type: "signed_out" } },
    ]);
    const serialized = JSON.stringify(MockBroadcastChannel.sentMessages);
    expect(serialized).not.toContain("token-initial");
    expect(serialized.toLowerCase()).not.toContain("token");
    locationReplaceSpy.mockRestore();
  });

  it("ignores stale in-flight refresh resolving 200 after signOut", async () => {
    let resolveStaleRefresh!: (value: Response) => void;

    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/auth/v1/auth/logout") {
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (!resolveStaleRefresh) {
        resolveStaleRefresh = () => {};
        return Promise.resolve(jsonResponse(initialSession));
      }
      return new Promise<Response>((resolve) => {
        resolveStaleRefresh = resolve;
      });
    });

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isInitializing).toBe(false));
    expect(result.current.user?.id).toBe(initialSession.user.id);

    let pendingRefresh!: Promise<AuthSession | null>;
    await act(async () => {
      pendingRefresh = result.current.refresh();
      await Promise.resolve();
      await result.current.signOut();
    });

    expect(result.current.user).toBeNull();
    expect(result.current.accessToken).toBeNull();

    await act(async () => {
      resolveStaleRefresh(jsonResponse(refreshedSession));
      await pendingRefresh;
    });

    expect(result.current.user).toBeNull();
    expect(result.current.accessToken).toBeNull();
  });

  it("ignores stale in-flight refresh failing 401 after signIn", async () => {
    let resolveStaleBootstrap!: (value: Response) => void;

    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/auth/v1/auth/login") {
        return Promise.resolve(jsonResponse(refreshedSession));
      }
      return new Promise<Response>((resolve) => {
        resolveStaleBootstrap = resolve;
      });
    });

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(resolveStaleBootstrap).toBeTypeOf("function"));

    await act(async () => {
      await result.current.signIn("student@astanait.edu.kz", "secret");
    });
    expect(result.current.accessToken).toBe("token-refreshed");

    await act(async () => {
      resolveStaleBootstrap(new Response(null, { status: 401 }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.user?.id).toBe(refreshedSession.user.id);
    expect(result.current.accessToken).toBe("token-refreshed");
  });

  it("uses server message instead of outage copy for non-transient 403 bootstrap error", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          type: "urn:examory:problem:origin_forbidden",
          title: "Forbidden",
          status: 403,
          code: "origin_forbidden",
          detail: "cross-origin request rejected",
        }),
        {
          status: 403,
          headers: { "Content-Type": "application/problem+json" },
        },
      ),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isInitializing).toBe(false));

    expect(result.current.bootstrapError).toBe("cross-origin request rejected");
    expect(result.current.bootstrapError).not.toMatch(/cannot reach the server/i);
  });
});
