"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Info,
  Loader2,
  RotateCw,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/lib/auth/context";
import type { UserRole } from "@/lib/auth/types";
import {
  createReviewIdempotencyKey,
  GradingApiError,
  submitRiskReview,
} from "@/lib/grading/api";
import {
  EXPERIMENTAL_ANOMALY_NOTICE,
  type PerQuestionEvidenceRow,
  type PlagiarismMatch,
  type ReviewDecision,
  type RiskSignal,
} from "@/lib/grading/types";
import { formatAlmatyDateTime, formatDuration } from "@/lib/quizzes/format";
import { RiskSeverityBadge, RiskStatusBadge } from "./RiskListPanel";

interface RiskReviewDetailProps {
  risk: RiskSignal;
  etag: string;
  userRole: UserRole;
  externalNotice?: string | null;
  syncError?: string | null;
  isReloading?: boolean;
  onReviewed: (updated: RiskSignal, nextEtag: string) => void;
  onReload: (notice?: string) => void;
}

const MAX_COMMENT_LENGTH = 2000;
const VISIBLE_PEERS_LIMIT = 12;
const KNOWN_FEATURE_KEYS = new Set([
  "mean_answer_time_ms",
  "z_score",
  "synchronous_with",
  "changes_fraction",
  "per_question",
  "peer_comparison",
]);

function formatMilliseconds(ms: number): string {
  if (ms < 1000) {
    return `${Math.round(ms)} ms`;
  }
  return `${(Math.round(ms / 100) / 10).toFixed(1)} s (${Math.round(ms)} ms)`;
}

function formatExtraFeatureValue(value: unknown): string {
  if (value === null || value === undefined) return "None";
  if (Array.isArray(value)) {
    if (value.length === 0) return "None";
    return value
      .map((item) =>
        item !== null && typeof item === "object"
          ? JSON.stringify(item)
          : String(item),
      )
      .join(", ");
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function formatReferenceMedian(row: PerQuestionEvidenceRow): string {
  if (row.reference_scope === "unavailable" || row.reference_median_ms === null) {
    return "no reference";
  }
  const formatted = formatMilliseconds(row.reference_median_ms);
  if (row.reference_scope === "global_train") {
    return `${formatted} (compared with simulated data)`;
  }
  return formatted;
}

function formatPeerComparison(value: unknown): string {
  if (typeof value === "string") {
    if (/deadline/i.test(value)) {
      return "not compared, close to the deadline";
    }
    return value;
  }
  if (value && typeof value === "object") {
    const obj = value as { status?: unknown; reason?: unknown };
    const text = `${String(obj.status ?? "")} ${String(obj.reason ?? "")}`.trim();
    if (/deadline/i.test(text)) {
      return "not compared, close to the deadline";
    }
    return text || JSON.stringify(value);
  }
  return String(value);
}

function isPerQuestionRows(value: unknown): value is PerQuestionEvidenceRow[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        typeof (item as PerQuestionEvidenceRow).question_index === "number" &&
        typeof (item as PerQuestionEvidenceRow).first_answer_time_ms === "number" &&
        typeof (item as PerQuestionEvidenceRow).fast_threshold_ms === "number" &&
        typeof (item as PerQuestionEvidenceRow).is_fast === "boolean" &&
        typeof (item as PerQuestionEvidenceRow).answer_changed === "boolean",
    )
  );
}

function isPlagiarismMatches(value: unknown): value is PlagiarismMatch[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        typeof (item as PlagiarismMatch).submission_id === "string" &&
        typeof (item as PlagiarismMatch).similarity === "number",
    )
  );
}

export function RiskReviewDetail({
  risk,
  etag,
  userRole,
  externalNotice,
  syncError,
  isReloading = false,
  onReviewed,
  onReload,
}: RiskReviewDetailProps) {
  const { fetchWithAuth } = useAuth();

  const [comment, setComment] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [showAllPeers, setShowAllPeers] = useState(false);
  const [submittingDecision, setSubmittingDecision] =
    useState<ReviewDecision | null>(null);

  const pendingKeyRef = useRef<{ signature: string; key: string } | null>(null);

  const isAnomaly = risk.category === "risk.behavior_anomaly";
  const isPlagiarism = risk.category === "risk.plagiarism";
  const features = isAnomaly ? risk.evidence?.features : undefined;
  const perQuestionRows =
    features && isPerQuestionRows(features.per_question)
      ? features.per_question
      : [];
  const plagiarismMatches =
    isPlagiarism && isPlagiarismMatches(risk.evidence?.matches)
      ? risk.evidence.matches
      : null;

  const peers = Array.isArray(features?.synchronous_with)
    ? features.synchronous_with
    : [];
  const visiblePeers = showAllPeers ? peers : peers.slice(0, VISIBLE_PEERS_LIMIT);
  const displayedNotice = conflictNotice ?? externalNotice ?? null;
  const extraFeatures = features
    ? Object.entries(features).filter(([k]) => !KNOWN_FEATURE_KEYS.has(k))
    : [];

  const isTeacher = userRole === "teacher";
  const isOpen = risk.status === "open";
  const trimmedComment = comment.trim();
  const isSubmitting = submittingDecision !== null;

  async function handleReview(decision: ReviewDecision) {
    if (isSubmitting || !isTeacher || !isOpen) return;

    if (!trimmedComment) {
      setFormError("Please enter a reason before confirming or dismissing this signal.");
      return;
    }
    if (trimmedComment.length > MAX_COMMENT_LENGTH) {
      setFormError(`Reason must be ${MAX_COMMENT_LENGTH} characters or fewer.`);
      return;
    }

    setFormError(null);
    setConflictNotice(null);
    setSubmittingDecision(decision);

    const signature = `${decision}:${trimmedComment}`;
    if (pendingKeyRef.current?.signature !== signature) {
      pendingKeyRef.current = {
        signature,
        key: createReviewIdempotencyKey(risk.id),
      };
    }

    try {
      const result = await submitRiskReview(
        fetchWithAuth,
        risk.id,
        { decision, comment: trimmedComment },
        {
          ifMatch: etag,
          idempotencyKey: pendingKeyRef.current.key,
        },
      );
      pendingKeyRef.current = null;
      // POST /review omits evidence; retain the loaded evidence in the detail view.
      const merged: RiskSignal = {
        ...result.risk,
        evidence: result.risk.evidence ?? risk.evidence,
      };
      onReviewed(merged, result.etag);
    } catch (err) {
      if (
        err instanceof GradingApiError &&
        (err.code === "already_reviewed" || err.code === "version_mismatch")
      ) {
        pendingKeyRef.current = null;
        setConflictNotice(err.message);
        onReload(err.message);
        return;
      }
      setFormError(
        err instanceof GradingApiError
          ? err.message
          : "Unable to record your decision. Please try again.",
      );
    } finally {
      setSubmittingDecision(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/risks"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-medium text-secondary underline underline-offset-4 hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Back to risk signals</span>
          </Link>
          <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
            Signal review
          </h1>
          <p className="text-[13px] text-secondary">
            {risk.risk_id} · {risk.category}
            {risk.course_id ? ` · Course ${risk.course_id}` : ""}
            {risk.group_id ? ` · Group ${risk.group_id}` : ""}
            {" · Human review"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <RiskStatusBadge status={risk.status} />
          <RiskSeverityBadge level={risk.level} />
          <button
            type="button"
            onClick={() => onReload()}
            disabled={isReloading}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-border-control bg-surface px-3 text-[13px] font-medium text-ink hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
          >
            <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>{isReloading ? "Reloading..." : "Reload signal"}</span>
          </button>
        </div>
      </div>

      {isAnomaly && (
        <div className="flex items-start gap-2.5 rounded-[8px] border border-warning/40 bg-[#FFFBEB] px-4 py-3 text-[13px] font-medium leading-5 text-warning">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span>{EXPERIMENTAL_ANOMALY_NOTICE}</span>
        </div>
      )}

      {syncError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error-text"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>{syncError}</span>
          </div>
          <button
            type="button"
            onClick={() => onReload()}
            disabled={isReloading}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-error-border bg-surface px-3 text-[13px] font-medium text-error-text hover:bg-selected"
          >
            <RotateCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Attempt & signal summary bar */}
      <section className="rounded-[8px] border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-[16px] font-semibold text-ink">
              Target {risk.target_type} · {risk.target_id}
            </h2>
            {risk.attempt ? (
              <p className="text-[13px] leading-5 text-secondary">
                Student {risk.attempt.student_id} · Quiz {risk.attempt.quiz_id} · Submitted{" "}
                {formatAlmatyDateTime(risk.attempt.submitted_at)}
              </p>
            ) : risk.target_type === "attempt" ? (
              <p className="text-[13px] text-secondary">
                Attempt summary is not available yet for this signal.
              </p>
            ) : null}
          </div>

          {risk.attempt && (
            <dl className="flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
              <div>
                <dt className="text-secondary">Score (unchanged)</dt>
                <dd className="font-semibold text-ink">
                  {risk.attempt.score} / {risk.attempt.max_score}
                </dd>
              </div>
              <div>
                <dt className="text-secondary">Duration</dt>
                <dd className="font-medium text-ink">
                  {formatDuration(risk.attempt.duration_ms / 1000)}
                </dd>
              </div>
              <div>
                <dt className="text-secondary">Answer changes</dt>
                <dd className="font-medium text-ink">{risk.attempt.answers_changed}</dd>
              </div>
              {risk.processing_ms > 0 && (
                <div>
                  <dt className="text-secondary">Processing time</dt>
                  <dd className="font-medium text-ink">
                    {formatMilliseconds(risk.processing_ms)}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </section>

      {displayedNotice && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[8px] border border-warning/30 bg-[#FFFBEB] px-4 py-3 text-[13px] text-warning"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{displayedNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Explanation + Evidence */}
        <div className="space-y-6 lg:col-span-8">
          <section className="rounded-[8px] border border-border bg-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-ink">Explanation</h2>
              <span className="text-[13px] text-secondary">
                Model: {risk.model.name} ({risk.model.version})
              </span>
            </div>

            <p className="mt-3 text-[15px] leading-[1.5] text-ink">
              {risk.explanation}
            </p>

            <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
              <div>
                <dt className="text-[13px] text-secondary">Relative rank score</dt>
                <dd className="mt-1 text-[15px] font-semibold text-ink">
                  {risk.score.toFixed(3)}
                </dd>
                <dd className="text-[13px] text-secondary">0–1 ranking, not a probability</dd>
              </div>
              <div>
                <dt className="text-[13px] text-secondary">Signal occurred</dt>
                <dd className="mt-1 text-[13px] text-ink">
                  {formatAlmatyDateTime(risk.occurred_at)}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-secondary">Received by grading</dt>
                <dd className="mt-1 text-[13px] text-ink">
                  {formatAlmatyDateTime(risk.received_at)}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-[8px] border border-border bg-surface p-6">
            <h2 className="text-[16px] font-semibold text-ink">Observed evidence</h2>
            <p className="mt-1 text-[13px] text-secondary">
              Check the underlying measurements before recording a decision.
            </p>

            {isAnomaly ? (
              features ? (
                <div className="mt-4 space-y-5 border-t border-border pt-4">
                  <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-[6px] border border-border bg-page p-4">
                      <dt className="text-[13px] text-secondary">Mean answer time</dt>
                      <dd className="mt-1 text-[15px] font-semibold text-ink">
                        {typeof features.mean_answer_time_ms === "number"
                          ? formatMilliseconds(features.mean_answer_time_ms)
                          : "Not reported"}
                      </dd>
                    </div>

                    <div className="rounded-[6px] border border-border bg-page p-4">
                      <dt className="text-[13px] text-secondary">Score history z-score</dt>
                      <dd className="mt-1 text-[15px] font-semibold text-ink">
                        {features.z_score === null
                          ? "No prior history (first attempt)"
                          : typeof features.z_score === "number"
                            ? features.z_score.toFixed(2)
                            : "Not reported"}
                      </dd>
                    </div>

                    {typeof features.changes_fraction === "number" && (
                      <div className="rounded-[6px] border border-border bg-page p-4">
                        <dt className="text-[13px] text-secondary">Answer changes fraction</dt>
                        <dd className="mt-1 text-[15px] font-semibold text-ink">
                          {(features.changes_fraction * 100).toFixed(1)}%
                        </dd>
                      </div>
                    )}

                    {features.peer_comparison !== undefined &&
                      features.peer_comparison !== null && (
                        <div className="rounded-[6px] border border-border bg-page p-4">
                          <dt className="text-[13px] text-secondary">Peer comparison</dt>
                          <dd className="mt-1 text-[15px] font-medium text-ink">
                            {formatPeerComparison(features.peer_comparison)}
                          </dd>
                        </div>
                      )}

                    <div className="rounded-[6px] border border-border bg-page p-4 sm:col-span-2">
                      <dt className="text-[13px] text-secondary">Synchronous peer attempts</dt>
                      {peers.length > 0 ? (
                        <dd className="mt-2 space-y-2.5">
                          <p className="text-[13px] font-medium text-ink">
                            {peers.length} {peers.length === 1 ? "peer" : "peers"} observed
                          </p>
                          <ul className="flex flex-wrap gap-2">
                            {visiblePeers.map((peerId) => (
                              <li
                                key={peerId}
                                className="rounded-[6px] border border-border bg-surface px-2.5 py-1 text-[13px] text-ink"
                              >
                                {peerId}
                              </li>
                            ))}
                          </ul>
                          {peers.length > VISIBLE_PEERS_LIMIT && (
                            <button
                              type="button"
                              onClick={() => setShowAllPeers((prev) => !prev)}
                              className="inline-flex min-h-[44px] items-center rounded-[6px] border border-border bg-surface px-3 text-[13px] font-medium text-ink hover:bg-selected"
                            >
                              {showAllPeers
                                ? "Show fewer"
                                : `Show all ${peers.length} peers`}
                            </button>
                          )}
                        </dd>
                      ) : (
                        <dd className="mt-1 text-[15px] font-medium text-ink">
                          None observed
                        </dd>
                      )}
                    </div>

                    {extraFeatures.map(([key, value]) => (
                      <div key={key} className="rounded-[6px] border border-border bg-page p-4">
                        <dt className="text-[13px] text-secondary">{key}</dt>
                        <dd className="mt-1 break-words text-[13px] font-medium text-ink">
                          {formatExtraFeatureValue(value)}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {perQuestionRows.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-[13px]">
                        <caption className="pb-2 text-left text-[13px] font-semibold text-ink">
                          Per-question timing evidence
                        </caption>
                        <thead className="border-b border-border bg-selected text-ink">
                          <tr>
                            <th scope="col" className="px-3 py-2 font-semibold">Question</th>
                            <th scope="col" className="px-3 py-2 font-semibold">First answer time</th>
                            <th scope="col" className="px-3 py-2 font-semibold">Reference median</th>
                            <th scope="col" className="px-3 py-2 font-semibold">Fast limit</th>
                            <th scope="col" className="px-3 py-2 font-semibold">Fast</th>
                            <th scope="col" className="px-3 py-2 font-semibold">Changed</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {perQuestionRows.map((row) => (
                            <tr key={row.question_index}>
                              <td className="px-3 py-2 font-medium tabular-nums text-ink">
                                {row.question_index + 1}
                              </td>
                              <td className="px-3 py-2 tabular-nums text-ink">
                                {formatMilliseconds(row.first_answer_time_ms)}
                              </td>
                              <td className="px-3 py-2 text-ink">
                                {formatReferenceMedian(row)}
                              </td>
                              <td className="px-3 py-2 tabular-nums text-ink">
                                {formatMilliseconds(row.fast_threshold_ms)}
                              </td>
                              <td className="px-3 py-2 text-ink">
                                {row.is_fast ? "Yes" : "No"}
                              </td>
                              <td className="px-3 py-2 text-ink">
                                {row.answer_changed ? "Yes" : "No"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-4 border-t border-border pt-4 text-[15px] text-secondary">
                  No structured evidence measurements were attached to this signal.
                </p>
              )
            ) : isPlagiarism && plagiarismMatches ? (
              <div className="mt-4 space-y-4 border-t border-border pt-4">
                {plagiarismMatches.length === 0 ? (
                  <p className="text-[15px] text-secondary">
                    No matching submissions were listed in this signal.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {plagiarismMatches.map((match) => (
                      <li
                        key={match.submission_id}
                        className="rounded-[6px] border border-border bg-page p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[15px] font-semibold text-ink">
                            Matched submission: {match.submission_id}
                          </span>
                          <span className="text-[13px] font-medium tabular-nums text-ink">
                            Similarity: {(match.similarity * 100).toFixed(1)}%
                          </span>
                        </div>
                        {match.overlap_spans && match.overlap_spans.length > 0 ? (
                          <ul className="mt-2 space-y-1 text-[13px] text-secondary">
                            {match.overlap_spans.map((span, idx) => (
                              <li key={`${match.submission_id}-${idx}`}>
                                {span.token_count} tokens overlapping (target range{" "}
                                {span.target[0]}–{span.target[1]}, source range{" "}
                                {span.source[0]}–{span.source[1]})
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-[13px] text-secondary">
                            No overlap span details were attached.
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-[13px] text-secondary">
                  Matched text excerpts are not available on this screen yet.
                </p>
              </div>
            ) : (
              <p className="mt-4 border-t border-border pt-4 text-[15px] text-secondary">
                This evidence type is not supported here yet.
              </p>
            )}

            <p className="mt-4 flex items-center gap-1.5 border-t border-border pt-4 text-[13px] text-secondary">
              <Eye className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span>Evidence views are recorded in the audit log.</span>
            </p>
          </section>
        </div>

        {/* Right: Review decision panel */}
        <aside className="lg:col-span-4">
          <div className="rounded-[8px] border border-border bg-surface p-6">
            <h2 className="text-[16px] font-semibold text-ink">Review signal</h2>
            <p className="mt-1 text-[13px] text-secondary">
              {risk.risk_id} · {risk.target_id}
            </p>

            <div className="mt-3">
              <RiskStatusBadge status={risk.status} />
            </div>

            <div className="mt-4 rounded-[6px] bg-selected px-3.5 py-3 text-[13px] leading-5 text-ink">
              <p className="font-semibold">This decision does not change the grade.</p>
              <p className="mt-1 text-secondary">{risk.notice}</p>
            </div>

            {isOpen ? (
              isTeacher ? (
                <div className="mt-5 space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="review-comment"
                        className="block text-[13px] font-medium text-ink"
                      >
                        Reason for decision <span aria-hidden="true">*</span>
                      </label>
                      <span className="text-[13px] text-secondary">
                        {trimmedComment.length} / {MAX_COMMENT_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="review-comment"
                      name="comment"
                      rows={5}
                      required
                      aria-invalid={Boolean(formError)}
                      aria-describedby={
                        formError
                          ? "review-comment-error review-comment-help"
                          : "review-comment-help"
                      }
                      disabled={isSubmitting}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Explain what you verified in the attempt and evidence..."
                      className="block w-full rounded-[6px] border border-border-control bg-surface px-3 py-2.5 text-[15px] leading-[1.5] text-ink placeholder:text-secondary disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
                    />
                  </div>

                  {formError && (
                    <div
                      id="review-comment-error"
                      role="alert"
                      aria-live="polite"
                      className="flex items-start gap-2 rounded-[6px] border border-error-border bg-error-bg px-3 py-2.5 text-[13px] leading-5 text-error-text"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>{formError}</span>
                    </div>
                  )}

                  <p id="review-comment-help" className="text-[13px] text-secondary">
                    Required for either decision.
                  </p>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => void handleReview("confirmed")}
                      disabled={isSubmitting}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] bg-accent px-4 text-[15px] font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
                    >
                      {submittingDecision === "confirmed" ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                      )}
                      <span>
                        {submittingDecision === "confirmed"
                          ? "Confirming..."
                          : "Confirm signal"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleReview("dismissed")}
                      disabled={isSubmitting}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] border border-border-control bg-surface px-4 text-[15px] font-medium text-ink transition-colors hover:bg-selected disabled:cursor-not-allowed disabled:bg-selected disabled:text-secondary"
                    >
                      {submittingDecision === "dismissed" ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : (
                        <XCircle className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                      )}
                      <span>
                        {submittingDecision === "dismissed"
                          ? "Dismissing..."
                          : "Dismiss signal"}
                      </span>
                    </button>
                  </div>

                  <p className="text-[13px] text-secondary">
                    Applies to {risk.risk_id} only.
                  </p>
                </div>
              ) : (
                <p className="mt-5 text-[13px] leading-5 text-secondary">
                  Access restricted. Only teachers can review risk signals.
                </p>
              )
            ) : risk.review ? (
              <div className="mt-5 space-y-3 border-t border-border pt-4">
                <dl className="space-y-3 text-[13px]">
                  <div>
                    <dt className="text-secondary">Recorded decision</dt>
                    <dd className="mt-1 text-[15px] font-semibold capitalize text-ink">
                      {risk.review.decision}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-secondary">Reviewer</dt>
                    <dd className="mt-1 break-all text-ink">{risk.review.reviewer_id}</dd>
                  </div>
                  <div>
                    <dt className="text-secondary">Reviewed at</dt>
                    <dd className="mt-1 text-ink">
                      {formatAlmatyDateTime(risk.review.reviewed_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-secondary">Reason</dt>
                    <dd className="mt-1 whitespace-pre-wrap rounded-[6px] border border-border bg-page p-3 text-[15px] leading-[1.5] text-ink">
                      {risk.review.comment}
                    </dd>
                  </div>
                </dl>
                <p className="pt-1 text-[13px] text-secondary">
                  This decision is final and did not change the grade.
                </p>
              </div>
            ) : (
              <p className="mt-5 border-t border-border pt-4 text-[13px] text-secondary">
                This signal has been finalized.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
