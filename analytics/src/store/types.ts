export class StoreError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "StoreError";
  }
}

export interface MessageMetadata {
  partition: number;
  offset: string;
  key: string | null;
}

export interface QuizAttemptRecord {
  attempt_id: string;
  quiz_id: string;
  variant_id: string;
  student_id: string;
  course_id: string | null;
  group_id: string | null;
  status: "started" | "submitted";
  question_count: number | null;
  time_limit_sec: number | null;
  score: number | null;
  max_score: number | null;
  duration_ms: number | null;
  answers_changed: number;
  scoring_version: number | null;
  started_at: string | null;
  submitted_at: string | null;
  updated_at: string;
}

export interface SubmissionRecord {
  submission_id: string;
  assignment_id: string;
  student_id: string;
  course_id: string | null;
  group_id: string | null;
  attempt: number;
  kind: string;
  submitted_at: string;
  deadline_at: string;
  is_late: boolean;
  updated_at: string;
}

export interface MaterialCompletionRecord {
  student_id: string;
  course_id: string;
  material_id: string;
  module_id: string;
  completed_at: string;
  last_view_duration_ms: number;
}

export interface GradeRecord {
  target_type: "submission" | "attempt";
  target_id: string;
  student_id: string | null;
  course_id: string | null;
  group_id: string | null;
  grade: number;
  max_grade: number;
  rubric_id: string | null;
  rubric_version: number | null;
  graded_by: string;
  occurred_at: string;
}

export interface RiskReviewRecord {
  risk_id: string;
  target_type: string;
  target_id: string;
  decision: "confirmed" | "dismissed";
  reviewed_by: string;
  course_id: string | null;
  group_id: string | null;
  occurred_at: string;
}

export interface RejectedEventRecord {
  topic: string;
  partition: number;
  offset: string;
  key: string | null;
  event_id: string | null;
  reason: string;
  raw_value: string;
  rejected_at: string;
}

export interface TopicStatusRecord {
  topic: string;
  processed_count: number;
  duplicate_count: number;
  rejected_count: number;
  last_processed_at: string | null;
}

export interface SummaryFilter {
  course_id?: string;
  from?: string;
  to?: string;
}

export interface AnalyticsStore {
  ping(): Promise<boolean>;
  hasProcessedEvent(eventId: string): Promise<boolean>;
  markEventProcessed(eventId: string, eventType: string, topic: string, occurredAt: string): Promise<boolean>;
  recordTopicStat(topic: string, outcome: "processed" | "duplicate" | "rejected", at: string): Promise<void>;
  recordRejectedEvent(record: RejectedEventRecord): Promise<boolean>;

  upsertQuizAttemptStarted(record: {
    attempt_id: string;
    quiz_id: string;
    variant_id: string;
    student_id: string;
    course_id: string | null;
    group_id: string | null;
    question_count: number;
    time_limit_sec: number;
    started_at: string;
  }): Promise<void>;

  upsertQuizAttemptSubmitted(record: {
    attempt_id: string;
    quiz_id: string;
    variant_id: string;
    student_id: string;
    course_id: string | null;
    group_id: string | null;
    score: number;
    max_score: number;
    duration_ms: number;
    answers_changed: number;
    scoring_version: number | null;
    submitted_at: string;
  }): Promise<void>;

  upsertSubmission(record: SubmissionRecord): Promise<void>;
  recordMaterialCompletion(record: MaterialCompletionRecord): Promise<void>;
  upsertGrade(record: GradeRecord): Promise<void>;
  upsertRiskReview(record: RiskReviewRecord): Promise<void>;

  getTopicStatuses(): Promise<TopicStatusRecord[]>;
  getQuizAttempts(filter: SummaryFilter & { student_id?: string; group_id?: string }): Promise<QuizAttemptRecord[]>;
  getSubmissions(filter: SummaryFilter & { student_id?: string; group_id?: string }): Promise<SubmissionRecord[]>;
  getMaterialCompletions(filter: { student_id?: string; course_id?: string }): Promise<MaterialCompletionRecord[]>;
  getGrades(filter: SummaryFilter & { student_id?: string; group_id?: string }): Promise<GradeRecord[]>;
  getRejectedEvents(limit?: number): Promise<RejectedEventRecord[]>;
}
