"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Clock, RotateCw } from "lucide-react";
import { formatAlmatyDateTime } from "@/lib/quizzes/format";

interface FreshnessBannerProps {
  lastUpdatedAt: string | null;
  staleError: string | null;
  onRetry?: () => void;
  isRetrying?: boolean;
}

const STALE_AFTER_MS = 5 * 60 * 1000;

export function FreshnessBanner({
  lastUpdatedAt,
  staleError,
  onRetry,
  isRetrying = false,
}: FreshnessBannerProps) {
  const [isAgedStale, setIsAgedStale] = useState(false);

  useEffect(() => {
    if (!lastUpdatedAt) {
      return;
    }
    const updatedMs = new Date(lastUpdatedAt).getTime();
    if (Number.isNaN(updatedMs)) {
      return;
    }
    const check = () => {
      setIsAgedStale(Date.now() - updatedMs > STALE_AFTER_MS);
    };
    const initialTimer = setTimeout(check, 0);
    const interval = setInterval(check, 30_000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [lastUpdatedAt]);

  if (staleError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-warning/40 bg-[#FFFBEB] px-4 py-3 text-[13px] leading-5 text-warning"
      >
        <div className="flex items-start gap-2">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold">Showing stale data.</span>{" "}
            <span>{staleError}</span>
            {lastUpdatedAt && (
              <span className="block text-warning/90">
                Last updated: {formatAlmatyDateTime(lastUpdatedAt)}
              </span>
            )}
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={isRetrying}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-warning/40 bg-surface px-3 text-[13px] font-medium text-warning hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
          >
            <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>{isRetrying ? "Retrying..." : "Retry"}</span>
          </button>
        )}
      </div>
    );
  }

  if (!lastUpdatedAt) {
    return null;
  }

  return (
    <div
      role="status"
      className={`flex flex-wrap items-center gap-2 text-[13px] ${
        isAgedStale ? "text-warning" : "text-secondary"
      }`}
    >
      {isAgedStale ? (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      )}
      <span>
        {isAgedStale ? "Data may be stale · " : ""}
        Last updated: {formatAlmatyDateTime(lastUpdatedAt)}
      </span>
    </div>
  );
}
