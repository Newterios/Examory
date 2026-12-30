"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, GraduationCap, LogOut } from "lucide-react";
import { AuthApiError } from "@/lib/auth/api";
import { useAuth } from "@/lib/auth/context";
import { authNavigation } from "@/lib/auth/navigation";

const ROLE_LABELS: Record<string, string> = {
  student: "Student",
  teacher: "Teacher",
  admin: "Administrator",
  system: "System",
};

export default function DashboardPage() {
  const router = useRouter();
  const {
    user,
    isInitializing,
    connectionError,
    bootstrapError,
    signOut,
    retrySession,
  } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    if (!isInitializing && !user && !bootstrapError) {
      router.replace("/login");
    }
  }, [isInitializing, user, bootstrapError, router]);

  async function handleSignOut() {
    if (isSigningOut) return;
    setSignOutError(null);
    setIsSigningOut(true);
    try {
      await signOut();
      authNavigation.replaceLocation("/login");
    } catch (err) {
      setSignOutError(
        err instanceof AuthApiError
          ? err.message
          : "Could not sign out right now. Please check your connection and try again.",
      );
      setIsSigningOut(false);
    }
  }

  async function handleRetryConnection() {
    if (isRetrying) return;
    setIsRetrying(true);
    try {
      await retrySession();
    } finally {
      setIsRetrying(false);
    }
  }

  if (bootstrapError && !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-page px-4 py-12">
        <div className="w-full max-w-[420px] space-y-4 rounded-[8px] border border-border bg-surface p-6 sm:p-8">
          <div
            role="alert"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-[6px] border border-error-border bg-error-bg px-3 py-2.5 text-[13px] leading-5 text-error-text"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{bootstrapError}</span>
          </div>
          <button
            type="button"
            onClick={handleRetryConnection}
            disabled={isRetrying}
            className="flex h-[44px] w-full items-center justify-center rounded-[6px] bg-accent px-4 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
          >
            {isRetrying ? "Retrying..." : "Retry"}
          </button>
        </div>
      </main>
    );
  }

  if (isInitializing || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-page px-4">
        <p className="text-[15px] text-secondary">Loading session...</p>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-page">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-selected text-accent">
              <GraduationCap className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span className="text-[16px] font-semibold text-ink">Examory</span>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={isSigningOut}
            className="flex h-[44px] items-center gap-2 rounded-[6px] border border-border bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>{isSigningOut ? "Signing out..." : "Sign out"}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] space-y-6 px-4 py-8 sm:px-6">
        {connectionError && (
          <div
            role="alert"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-error-border bg-error-bg px-4 py-3 text-[13px] leading-5 text-error-text"
          >
            <span className="flex items-start gap-2">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>{connectionError}</span>
            </span>
            <button
              type="button"
              onClick={handleRetryConnection}
              disabled={isRetrying}
              className="flex h-[36px] shrink-0 items-center justify-center rounded-[6px] border border-error-border bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected disabled:cursor-not-allowed disabled:text-secondary"
            >
              {isRetrying ? "Retrying..." : "Retry"}
            </button>
          </div>
        )}

        {signOutError && (
          <div
            role="alert"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-error-border bg-error-bg px-4 py-3 text-[13px] leading-5 text-error-text"
          >
            <span className="flex items-start gap-2">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>You are still signed in. {signOutError}</span>
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="flex h-[36px] shrink-0 items-center justify-center rounded-[6px] border border-error-border bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected disabled:cursor-not-allowed disabled:text-secondary"
            >
              {isSigningOut ? "Retrying..." : "Retry"}
            </button>
          </div>
        )}

        <div className="space-y-1">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
            Welcome, {user.display_name}
          </h1>
          <p className="text-[15px] leading-[1.5] text-secondary">
            Signed in as {user.email}
          </p>
        </div>

        <section className="rounded-[8px] border border-border bg-surface p-6">
          <h2 className="text-[16px] font-semibold text-ink">Account</h2>
          <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
            <div>
              <dt className="text-[13px] text-secondary">Role</dt>
              <dd className="mt-1 text-[15px] font-medium text-ink">
                {ROLE_LABELS[user.role] ?? user.role}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-secondary">Status</dt>
              <dd className="mt-1 text-[15px] font-medium capitalize text-ink">
                {user.status}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-secondary">Group</dt>
              <dd className="mt-1 text-[15px] font-medium text-ink">
                {user.group_id ?? "Not assigned"}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-[8px] border border-border bg-surface p-6">
          <h2 className="text-[16px] font-semibold text-ink">Upcoming M4 views</h2>
          <p className="mt-2 text-[15px] leading-[1.5] text-secondary">
            This is the initial authenticated shell for the Examory web client (LMS-45).
            Upcoming views will connect quiz taking, teacher risk review, and personalized
            learning analytics to the platform services.
          </p>
        </section>
      </main>
    </div>
  );
}
