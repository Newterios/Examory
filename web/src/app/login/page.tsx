"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, GraduationCap } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";
import { useAuth } from "@/lib/auth/context";

export default function LoginPage() {
  const router = useRouter();
  const { user, isInitializing, bootstrapError, retrySession } = useAuth();
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    if (!isInitializing && user) {
      router.replace("/dashboard");
    }
  }, [isInitializing, user, router]);

  async function handleRetry() {
    if (isRetrying) return;
    setIsRetrying(true);
    try {
      await retrySession();
    } finally {
      setIsRetrying(false);
    }
  }

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen flex-col items-center justify-center bg-page px-4 py-12"
    >
      <div className="w-full max-w-[420px] rounded-[8px] border border-border bg-surface p-6 sm:p-8">
        <div className="mb-6 flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-selected text-accent">
              <GraduationCap className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span className="text-[22px] font-semibold tracking-tight text-ink">
              Examory
            </span>
          </div>
          <div className="space-y-1">
            <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
              Sign in
            </h1>
            <p className="text-[15px] leading-[1.5] text-secondary">
              Sign in to your university account
            </p>
          </div>
        </div>

        {bootstrapError && !user ? (
          <div className="space-y-4">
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
              onClick={handleRetry}
              disabled={isRetrying}
              className="flex h-[44px] w-full items-center justify-center rounded-[6px] bg-accent px-4 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
            >
              {isRetrying ? "Retrying..." : "Retry"}
            </button>
          </div>
        ) : (
          <LoginForm />
        )}
      </div>
    </main>
  );
}
