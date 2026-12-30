"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AuthApiError,
  login as apiLogin,
  logout as apiLogout,
  refreshSession,
} from "./api";
import { authNavigation } from "./navigation";
import type { AuthSession, AuthUser } from "./types";

const AUTH_BROADCAST_CHANNEL = "examory-auth";
const REFRESH_COOLDOWN_MS = 5_000;
const BASE_RETRY_DELAY_MS = 2_000;
const MAX_RETRY_DELAY_MS = 30_000;
const MIN_RETRY_AFTER_MS = 1_000;

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  isInitializing: boolean;
  connectionError: string | null;
  bootstrapError: string | null;
  signIn: (email: string, password: string) => Promise<AuthSession>;
  signOut: () => Promise<void>;
  refresh: () => Promise<AuthSession | null>;
  retrySession: () => Promise<AuthSession | null>;
  fetchWithAuth: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function computeRefreshDelayMs(expiresInSeconds: number): number {
  return Math.max((expiresInSeconds - 60) * 1000, 10_000);
}

function isSameUser(previous: AuthUser | null, next: AuthUser): boolean {
  if (!previous) {
    return false;
  }
  return (
    previous.id === next.id &&
    previous.email === next.email &&
    previous.display_name === next.display_name &&
    previous.role === next.role &&
    previous.status === next.status &&
    previous.group_id === next.group_id
  );
}

function isTransientRefreshError(error: unknown): boolean {
  return (
    error instanceof AuthApiError &&
    (error.status === 0 || error.status === 429 || error.status >= 500)
  );
}

function computeRetryDelayMs(error: unknown, attempt: number): number {
  if (error instanceof AuthApiError && error.retryAfterMs !== undefined) {
    return Math.max(error.retryAfterMs, MIN_RETRY_AFTER_MS);
  }
  return Math.min(BASE_RETRY_DELAY_MS * 2 ** attempt, MAX_RETRY_DELAY_MS);
}

function toBootstrapMessage(error: unknown): string {
  if (error instanceof AuthApiError) {
    if (error.status === 429) {
      return "Cannot reach the server right now. Too many requests; please wait a moment and try again.";
    }
    if (error.status === 0 || error.status >= 500) {
      return "Cannot reach the server. Please check your connection and try again.";
    }
    return error.message;
  }
  return "Cannot reach the server. Please check your connection and try again.";
}

function toConnectionMessage(error: unknown): string {
  if (error instanceof AuthApiError) {
    return error.message;
  }
  return "Cannot reach the server. Trying to reconnect.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Keep access tokens strictly in React memory (never localStorage/sessionStorage).
  // Refresh tokens are managed solely via the HttpOnly; SameSite=Strict cookie.
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  const accessTokenRef = useRef<string | null>(null);
  const hasSessionRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttemptRef = useRef(0);
  const refreshCooldownUntilRef = useRef(0);
  const sessionEpochRef = useRef(0);
  const mountedRef = useRef(true);
  const authChannelRef = useRef<BroadcastChannel | null>(null);
  const refreshFnRef = useRef<() => Promise<AuthSession | null>>(async () => null);

  const clearRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, []);

  const clearSession = useCallback(() => {
    sessionEpochRef.current += 1;
    clearRefreshTimer();
    accessTokenRef.current = null;
    hasSessionRef.current = false;
    retryAttemptRef.current = 0;
    refreshCooldownUntilRef.current = 0;
    if (mountedRef.current) {
      setAccessToken(null);
      setUser(null);
      setConnectionError(null);
      setBootstrapError(null);
    }
  }, [clearRefreshTimer]);

  const applySession = useCallback(
    (session: AuthSession) => {
      clearRefreshTimer();
      accessTokenRef.current = session.access_token;
      hasSessionRef.current = true;
      retryAttemptRef.current = 0;
      if (mountedRef.current) {
        setAccessToken(session.access_token);
        setUser((prev) => (isSameUser(prev, session.user) ? prev : session.user));
        setConnectionError(null);
        setBootstrapError(null);
        refreshTimerRef.current = setTimeout(() => {
          void refreshFnRef.current();
        }, computeRefreshDelayMs(session.expires_in));
      }
    },
    [clearRefreshTimer],
  );

  const scheduleRetry = useCallback(
    (error: unknown) => {
      if (!mountedRef.current) {
        return;
      }
      clearRefreshTimer();
      const delayMs = computeRetryDelayMs(error, retryAttemptRef.current);
      retryAttemptRef.current += 1;
      refreshTimerRef.current = setTimeout(() => {
        void refreshFnRef.current();
      }, delayMs);
    },
    [clearRefreshTimer],
  );

  const refresh = useCallback(async (): Promise<AuthSession | null> => {
    const epoch = sessionEpochRef.current;
    try {
      const session = await refreshSession();
      if (!mountedRef.current || epoch !== sessionEpochRef.current) {
        return null;
      }
      applySession(session);
      return session;
    } catch (error) {
      if (!mountedRef.current || epoch !== sessionEpochRef.current) {
        return null;
      }
      if (error instanceof AuthApiError && error.status === 401) {
        clearSession();
        return null;
      }
      if (hasSessionRef.current) {
        setConnectionError(toConnectionMessage(error));
      } else {
        setBootstrapError(toBootstrapMessage(error));
      }
      if (isTransientRefreshError(error)) {
        scheduleRetry(error);
      }
      return null;
    }
  }, [applySession, clearSession, scheduleRetry]);

  const retrySession = useCallback(async (): Promise<AuthSession | null> => {
    retryAttemptRef.current = 0;
    clearRefreshTimer();
    return refresh();
  }, [clearRefreshTimer, refresh]);

  useEffect(() => {
    refreshFnRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    mountedRef.current = true;
    let active = true;

    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
      channel.onmessage = (event: MessageEvent) => {
        if (
          event.data &&
          typeof event.data === "object" &&
          (event.data as { type?: unknown }).type === "signed_out"
        ) {
          clearSession();
          authNavigation.replaceLocation("/login");
        }
      };
      authChannelRef.current = channel;
    }

    async function bootstrapSession() {
      try {
        await refresh();
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    }

    void bootstrapSession();

    return () => {
      active = false;
      mountedRef.current = false;
      clearRefreshTimer();
      authChannelRef.current?.close();
      authChannelRef.current = null;
    };
  }, [clearRefreshTimer, clearSession, refresh]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const session = await apiLogin({ email, password });
      sessionEpochRef.current += 1;
      refreshCooldownUntilRef.current = 0;
      applySession(session);
      return session;
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    await apiLogout();
    clearSession();
    // Broadcast carries no tokens or personal data.
    authChannelRef.current?.postMessage({ type: "signed_out" });
  }, [clearSession]);

  const fetchWithAuth = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
      const buildHeaders = (token: string | null) => {
        const headers = new Headers(init.headers);
        if (token) {
          headers.set("Authorization", `Bearer ${token}`);
        }
        return headers;
      };

      const urlString =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const isAuthEndpoint = urlString.includes("/api/auth/v1/auth/");

      const epoch = sessionEpochRef.current;
      const response = await fetch(input, {
        ...init,
        credentials: init.credentials ?? "include",
        headers: buildHeaders(accessTokenRef.current),
      });

      if (response.status !== 401 || isAuthEndpoint) {
        return response;
      }

      if (epoch !== sessionEpochRef.current || Date.now() < refreshCooldownUntilRef.current) {
        return response;
      }

      const session = await refresh();
      if (!session) {
        if (epoch === sessionEpochRef.current) {
          refreshCooldownUntilRef.current = Date.now() + REFRESH_COOLDOWN_MS;
        }
        return response;
      }

      const retryResponse = await fetch(input, {
        ...init,
        credentials: init.credentials ?? "include",
        headers: buildHeaders(session.access_token),
      });

      if (retryResponse.status === 401 && epoch === sessionEpochRef.current) {
        refreshCooldownUntilRef.current = Date.now() + REFRESH_COOLDOWN_MS;
      }

      return retryResponse;
    },
    [refresh],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isInitializing,
      connectionError,
      bootstrapError,
      signIn,
      signOut,
      refresh,
      retrySession,
      fetchWithAuth,
    }),
    [
      user,
      accessToken,
      isInitializing,
      connectionError,
      bootstrapError,
      signIn,
      signOut,
      refresh,
      retrySession,
      fetchWithAuth,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
