export type RiskLevel = "low" | "medium" | "high";

export type RiskStatus = "open" | "confirmed" | "dismissed";

export type ReviewDecision = "confirmed" | "dismissed";

export type ReferenceScope = "item_train" | "global_train" | "unavailable";

export interface RiskModelInfo {
  name: string;
  version: string;
}

export interface RiskAttemptSummary {
  attempt_id: string;
  student_id: string;
  quiz_id: string;
  variant_id: string;
  course_id: string;
  group_id: string;
  score: number;
  max_score: number;
  duration_ms: number;
  answers_changed: number;
  reason: string;
  submitted_at: string;
}

export interface RiskReviewRecord {
  decision: ReviewDecision;
  comment: string;
  reviewer_id: string;
  reviewed_at: string;
}

export interface PerQuestionEvidenceRow {
  question_index: number;
  first_answer_time_ms: number;
  reference_median_ms: number | null;
  reference_scope: ReferenceScope;
  fast_threshold_ms: number;
  is_fast: boolean;
  answer_changed: boolean;
}

export interface PeerComparisonObject {
  status?: string;
  reason?: string;
  [key: string]: unknown;
}

export interface BehaviorAnomalyFeatures {
  mean_answer_time_ms?: number;
  z_score?: number | null;
  synchronous_with?: string[];
  changes_fraction?: number;
  per_question?: PerQuestionEvidenceRow[];
  peer_comparison?: string | PeerComparisonObject | null;
  [key: string]: unknown;
}

export interface PlagiarismOverlapSpan {
  target: [number, number];
  source: [number, number];
  token_count: number;
}

export interface PlagiarismMatch {
  submission_id: string;
  similarity: number;
  overlap_spans?: PlagiarismOverlapSpan[];
}

export interface RiskEvidence {
  features?: BehaviorAnomalyFeatures;
  matches?: PlagiarismMatch[];
  [key: string]: unknown;
}

export interface RiskSignal {
  id: string;
  risk_id: string;
  category: string;
  target_type: string;
  target_id: string;
  score: number;
  level: RiskLevel;
  model: RiskModelInfo;
  explanation: string;
  evidence?: RiskEvidence;
  course_id: string | null;
  group_id: string | null;
  status: RiskStatus;
  version: number;
  occurred_at: string;
  received_at: string;
  processing_ms: number;
  attempt: RiskAttemptSummary | null;
  review: RiskReviewRecord | null;
  notice: string;
}

export interface RiskListPage {
  items: RiskSignal[];
  next_cursor: string | null;
  notice: string;
}

export interface RiskDetailResult {
  risk: RiskSignal;
  etag: string;
}

export interface RiskListFilter {
  status?: RiskStatus;
  courseId?: string;
  quizId?: string;
  limit?: number;
  cursor?: string;
}

export const DEFAULT_RISK_NOTICE =
  "A risk signal is a relative ranking for teacher review, not a finding of misconduct. It does not change any grade. Absence of a signal is not evidence of integrity.";

export const EXPERIMENTAL_ANOMALY_NOTICE =
  "Experimental signal. The model is not calibrated and marks ordinary attempts too. It is no proof.";
