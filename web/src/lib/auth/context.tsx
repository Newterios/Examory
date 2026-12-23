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
import { login as apiLogin, logout as apiLogout, refreshSession } from "./api";
import type { AuthSession, AuthUser } from "./types";

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  isInitializing: boolean;
  signIn: (email: string, password: string) => Promise<AuthSession>;
  signOut: () => Promise<void>;
  refresh: () => Promise<AuthSession | null>;
  fetchWithAuth: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function computeRefreshDelayMs(expiresInSeconds: number): number {
  return Math.max((expiresInSeconds - 60) * 1000, 10_000);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Keep access tokens strictly in React memory (never localStorage/sessionStorage).
  // Refresh tokens are managed solely via the HttpOnly; SameSite=Strict cookie.
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const accessTokenRef = useRef<string | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const refreshFnRef = useRef<() => Promise<AuthSession | null>>(async () => null);

  const clearRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, []);

  const clearSession = useCallback(() => {
    clearRefreshTimer();
    accessTokenRef.current = null;
    if (mountedRef.current) {
      setAccessToken(null);
      setUser(null);
    }
  }, [clearRefreshTimer]);

  const applySession = useCallback(
    (session: AuthSession) => {
      clearRefreshTimer();
      accessTokenRef.current = session.access_token;
      if (mountedRef.current) {
        setAccessToken(session.access_token);
        setUser(session.user);
      }
      refreshTimerRef.current = setTimeout(() => {
        void refreshFnRef.current();
      }, computeRefreshDelayMs(session.expires_in));
    },
    [clearRefreshTimer],
  );

  const refresh = useCallback(async (): Promise<AuthSession | null> => {
    try {
      const session = await refreshSession();
      applySession(session);
      return session;
    } catch {
      clearSession();
      return null;
    }
  }, [applySession, clearSession]);

  useEffect(() => {
    refreshFnRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    mountedRef.current = true;
    let active = true;

    async function bootstrapSession() {
      try {
        const session = await refreshSession();
        if (!active) return;
        applySession(session);
      } catch {
        if (!active) return;
        clearSession();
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
    };
  }, [applySession, clearSession, clearRefreshTimer]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const session = await apiLogin({ email, password });
      applySession(session);
      return session;
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    try {
      await apiLogout();
    } finally {
      clearSession();
    }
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

      const response = await fetch(input, {
        ...init,
        credentials: init.credentials ?? "include",
        headers: buildHeaders(accessTokenRef.current),
      });

      if (response.status !== 401 || isAuthEndpoint) {
        return response;
      }

      const session = await refresh();
      if (!session) {
        return response;
      }

      return fetch(input, {
        ...init,
        credentials: init.credentials ?? "include",
        headers: buildHeaders(session.access_token),
      });
    },
    [refresh],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isInitializing,
      signIn,
      signOut,
      refresh,
      fetchWithAuth,
    }),
    [user, accessToken, isInitializing, signIn, signOut, refresh, fetchWithAuth],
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
