"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, GraduationCap, RotateCw } from "lucide-react";
import { RiskReviewDetail } from "@/components/grading/RiskReviewDetail";
import { useAuth } from "@/lib/auth/context";
import { getRisk, GradingApiError } from "@/lib/grading/api";
import type { RiskSignal } from "@/lib/grading/types";

function RiskDetailContent() {
  const params = useParams<{ riskId: string }>();
  const router = useRouter();
  const { user, isInitializing, bootstrapError, fetchWithAuth } = useAuth();

  const userId = user?.id;
  const userRole = user?.role;
  const riskId = params.riskId;
  const canViewRisks = userRole === "teacher";

  const [risk, setRisk] = useState<RiskSignal | null>(null);
  const [etag, setEtag] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [isReloading, setIsReloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNotice, setReloadNotice] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  const hasLoadedRef = useRef(false);
  const loadedKeyRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleReload = useCallback((notice?: string) => {
    setReloadNotice(notice ?? null);
    if (hasLoadedRef.current) {
      setIsReloading(true);
    } else {
      setIsLoading(true);
    }
    setError(null);
    setReloadCount((n) => n + 1);
  }, []);

  const handleReviewed = useCallback((updated: RiskSignal, nextEtag: string) => {
    setReloadNotice(null);
    setRisk(updated);
    setEtag(nextEtag);
  }, []);

  useEffect(() => {
    if (isInitializing) return;
    if (!userId) {
      if (!bootstrapError) {
        router.replace("/login");
      }
      return;
    }
    if (!canViewRisks) {
      return;
    }

    const fetchKey = `${userId}:${riskId}:${reloadCount}`;
    if (loadedKeyRef.current === fetchKey) {
      return;
    }
    loadedKeyRef.current = fetchKey;

    getRisk(fetchWithAuth, riskId)
      .then((result) => {
        if (!mountedRef.current || loadedKeyRef.current !== fetchKey) return;
        hasLoadedRef.current = true;
        setRisk(result.risk);
        setEtag(result.etag);
        setError(null);
      })
      .catch((err) => {
        if (!mountedRef.current || loadedKeyRef.current !== fetchKey) return;
        setError(
          err instanceof GradingApiError
            ? err.message
            : "Unable to load this risk signal. Please try again.",
        );
      })
      .finally(() => {
        if (!mountedRef.current || loadedKeyRef.current !== fetchKey) return;
        setIsLoading(false);
        setIsReloading(false);
      });
  }, [
    isInitializing,
    userId,
    userRole,
    canViewRisks,
    bootstrapError,
    router,
    fetchWithAuth,
    riskId,
    reloadCount,
  ]);

  return (
    <div className="min-h-screen bg-page">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex min-h-[44px] items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-selected text-accent">
              <GraduationCap className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
            </span>
            <span className="text-[16px] font-semibold text-ink">Examory</span>
          </Link>
          <Link
            href="/risks"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-medium text-secondary underline underline-offset-4 hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>All signals</span>
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6"
      >
        {isInitializing ? (
          <div
            role="status"
            aria-busy="true"
            className="rounded-[8px] border border-border bg-surface p-6 text-[15px] text-secondary"
          >
            Loading session...
          </div>
        ) : !userId ? null : !canViewRisks ? (
          <div className="mx-auto max-w-[640px] space-y-4 rounded-[8px] border border-border bg-surface p-6">
            <h1 className="text-[22px] font-semibold text-ink">Access restricted</h1>
            <p className="text-[15px] leading-[1.5] text-secondary">
              Risk signals and evidence are available only to teachers. Students and
              administrators do not have default access to risk signals or evidence.
            </p>
            <Link
              href="/dashboard"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-border-control bg-surface px-4 text-[13px] font-medium text-ink hover:bg-selected"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Back to dashboard</span>
            </Link>
          </div>
        ) : isLoading && !risk ? (
          <div
            role="status"
            aria-busy="true"
            className="rounded-[8px] border border-border bg-surface p-6 text-[15px] text-secondary"
          >
            Loading risk signal...
          </div>
        ) : error && !risk ? (
          <div className="mx-auto max-w-[640px] space-y-4 rounded-[8px] border border-error-border bg-error-bg p-6 text-error-text">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <div className="space-y-1">
                <h1 className="text-[16px] font-semibold">Unable to open risk signal</h1>
                <p className="text-[13px] leading-5">{error}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => handleReload()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-error-text bg-surface px-4 text-[13px] font-medium text-error-text hover:bg-selected"
              >
                <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>Retry</span>
              </button>
              <Link
                href="/risks"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-border-control bg-surface px-4 text-[13px] font-medium text-ink hover:bg-selected"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>Back to risk signals</span>
              </Link>
            </div>
          </div>
        ) : risk && userRole ? (
          <RiskReviewDetail
            risk={risk}
            etag={etag}
            userRole={userRole}
            externalNotice={reloadNotice}
            syncError={error}
            isReloading={isReloading}
            onReviewed={handleReviewed}
            onReload={handleReload}
          />
        ) : null}
      </main>
    </div>
  );
}

export default function RiskDetailPage() {
  return (
    <Suspense
      fallback={
        <main
          id="main-content"
          tabIndex={-1}
          className="flex min-h-screen items-center justify-center bg-page px-4"
        >
          <p role="status" aria-busy="true" className="text-[15px] text-secondary">
            Loading risk signal...
          </p>
        </main>
      }
    >
      <RiskDetailContent />
    </Suspense>
  );
}
