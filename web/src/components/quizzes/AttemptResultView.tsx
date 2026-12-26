"use client";

import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock } from "lucide-react";
import { formatAlmatyDateTime } from "@/lib/quizzes/format";
import type { AttemptResult, AttemptStatus } from "@/lib/quizzes/types";

interface AttemptResultViewProps {
  status: AttemptStatus;
  attemptNo: number;
  finishedAt: string | null;
  result: AttemptResult | null;
}

export function AttemptResultView({
  status,
  attemptNo,
  finishedAt,
  result,
}: AttemptResultViewProps) {
  const resolvedStatus = result?.status ?? status;
  const isTimedOut = resolvedStatus === "timed_out";
  const resolvedFinishedAt = result?.finished_at ?? finishedAt;
  const hasScore =
    result !== null &&
    typeof result.score === "number" &&
    typeof result.max_score === "number";

  return (
    <section className="mx-auto max-w-[640px] rounded-[8px] border border-border bg-surface p-6 sm:p-8">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          {isTimedOut ? (
            <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-warning/30 bg-[#FFFBEB] px-2.5 py-1 text-[13px] font-medium text-warning">
              <Clock className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              Timed out
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-selected px-2.5 py-1 text-[13px] font-medium text-accent">
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              Submitted
            </span>
          )}
          <span className="text-[13px] text-secondary">Attempt #{attemptNo}</span>
        </div>

        <div className="space-y-1">
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
            {isTimedOut ? "Attempt time ended" : "Attempt submitted"}
          </h1>
          <p className="text-[15px] leading-[1.5] text-secondary">
            {isTimedOut
              ? "Your saved answers were finalized automatically when the timer expired."
              : "Your answers have been recorded and finalized."}
          </p>
        </div>

        <dl className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <div>
            <dt className="text-[13px] text-secondary">Finalized</dt>
            <dd className="mt-1 text-[15px] font-medium text-ink">
              {resolvedFinishedAt ? formatAlmatyDateTime(resolvedFinishedAt) : "Recorded"}
            </dd>
          </div>

          <div>
            <dt className="text-[13px] text-secondary">Score</dt>
            <dd className="mt-1 text-[15px] font-medium text-ink">
              {hasScore ? `${result.score} / ${result.max_score}` : "Score hidden by instructor"}
            </dd>
          </div>
        </dl>

        <div className="border-t border-border pt-4">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-accent px-4 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Back to dashboard</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
