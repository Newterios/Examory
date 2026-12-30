import { z } from "zod";

const UUID_V7_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

const EVENT_TYPE_REGEX = /^[a-z]+(_[a-z]+)*\.[a-z]+(_[a-z]+)*$/;

const rfc3339TimestampSchema = z.iso.datetime({
  offset: true,
  message: "must be a valid RFC 3339 timestamp with timezone offset (Z or ±HH:MM)",
});

const uuidV7Schema = z.string().regex(UUID_V7_REGEX, "must be a valid UUIDv7");

export const actorRoleSchema = z.enum(["student", "teacher", "admin", "system"]);

export const eventEnvelopeSchema = z.object({
  event_id: uuidV7Schema,
  event_type: z
    .string()
    .max(64)
    .regex(EVENT_TYPE_REGEX, "must match domain.action snake_case format"),
  version: z.literal(1),
  occurred_at: rfc3339TimestampSchema,
  producer: z.string().min(1).max(128),
  actor: z.object({
    user_id: z.string().min(1).max(128),
    role: actorRoleSchema,
  }),
  context: z.object({
    course_id: z.string().min(1).max(128).nullable(),
    group_id: z.string().min(1).max(128).nullable(),
    session_id: z.string().min(1).max(128).nullable(),
  }),
  payload: z.record(z.string(), z.unknown()),
});

export type EventEnvelope = z.infer<typeof eventEnvelopeSchema>;

// ---- Inbound payload schemas (docs/03_architecture/events.md v0.2) ----
// Aligned with PR #31 JSON Schemas (origin/LMS-38-m4-quiz-core:docs/03_architecture/schemas/).

export const quizStartedPayloadSchema = z.object({
  attempt_id: z.string().min(1).max(64),
  quiz_id: z.string().min(1).max(64),
  variant_id: z.string().min(1).max(64),
  question_count: z.number().int().min(1).max(200),
  time_limit_sec: z.number().int().min(1).max(86400),
  exam_session_id: z.string().min(1).max(64).nullable(),
});

export const quizAnsweredPayloadSchema = z.object({
  attempt_id: z.string().min(1).max(64),
  question_id: z.string().min(1).max(64),
  question_index: z.number().int().min(0).max(199),
  answer_hash: z.string().regex(SHA256_HEX_REGEX, "must be a 64-character lowercase SHA-256 hex digest"),
  is_change: z.boolean(),
  time_since_shown_ms: z.number().int().nonnegative(),
  time_since_attempt_start_ms: z.number().int().nonnegative(),
});

export const quizSubmittedPayloadSchema = z.object({
  attempt_id: z.string().min(1).max(64),
  quiz_id: z.string().min(1).max(64),
  variant_id: z.string().min(1).max(64),
  score: z.number().int().nonnegative(),
  max_score: z.number().int().positive(),
  duration_ms: z.number().int().nonnegative(),
  answers_changed: z.number().int().nonnegative(),
  reason: z.enum(["submitted", "timed_out"]).optional(),
  scoring_version: z.number().int().positive().optional(),
});

export const submissionFileSchema = z.object({
  file_id: z.string().min(1),
  name: z.string().min(1),
  size: z.number().int().nonnegative(),
  sha256: z.string().min(1),
});

export const submissionCreatedPayloadSchema = z.object({
  submission_id: z.string().min(1),
  assignment_id: z.string().min(1),
  attempt: z.number().int().positive(),
  kind: z.string().min(1),
  language: z.string().min(1).optional(),
  text_ref: z.string().min(1).nullable().optional(),
  files: z.array(submissionFileSchema).optional(),
  submitted_at: rfc3339TimestampSchema,
  deadline_at: rfc3339TimestampSchema,
});

export const fileUploadedPayloadSchema = z.object({
  file_id: z.string().min(1),
  name: z.string().min(1).optional(),
  size: z.number().int().nonnegative().optional(),
  sha256: z.string().min(1).optional(),
});

export const rubricScoreSchema = z.object({
  criterion_id: z.string().min(1),
  score: z.number().nonnegative(),
});

export const gradeAssignedPayloadSchema = z.object({
  target_type: z.enum(["submission", "attempt"]),
  target_id: z.string().min(1),
  grade: z.number().nonnegative(),
  max_grade: z.number().nonnegative(),
  rubric_id: z.string().min(1).optional(),
  rubric_version: z.number().int().positive().optional(),
  rubric_scores: z.array(rubricScoreSchema).optional(),
  graded_by: z.string().min(1),
});

export const riskReviewedPayloadSchema = z.object({
  risk_id: z.string().min(1).max(64),
  target_type: z.enum(["submission", "attempt", "exam_session", "variant"]),
  target_id: z.string().min(1).max(64),
  decision: z.enum(["confirmed", "dismissed"]),
  reviewed_by: z.string().min(1).max(64),
  comment: z.string().max(2000),
});

export const materialViewedPayloadSchema = z.object({
  material_id: z.string().min(1),
  module_id: z.string().min(1),
  view_duration_ms: z.number().int().nonnegative(),
  completed: z.boolean(),
});

export const courseEventPayloadSchema = z.object({
  course_id: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
});

export const assignmentPublishedPayloadSchema = z.object({
  assignment_id: z.string().min(1),
  title: z.string().min(1).optional(),
  deadline_at: rfc3339TimestampSchema.optional(),
});

export const INBOUND_PAYLOAD_SCHEMAS: ReadonlyMap<string, z.ZodType> = new Map<
  string,
  z.ZodType
>([
  ["quiz.started", quizStartedPayloadSchema],
  ["quiz.answered", quizAnsweredPayloadSchema],
  ["quiz.submitted", quizSubmittedPayloadSchema],
  ["submission.created", submissionCreatedPayloadSchema],
  ["file.uploaded", fileUploadedPayloadSchema],
  ["grade.assigned", gradeAssignedPayloadSchema],
  ["risk.reviewed", riskReviewedPayloadSchema],
  ["material.viewed", materialViewedPayloadSchema],
  ["course.created", courseEventPayloadSchema],
  ["course.updated", courseEventPayloadSchema],
  ["assignment.published", assignmentPublishedPayloadSchema],
]);

export const ANALYTICS_TOPICS = [
  "lms.quizzes",
  "lms.submissions",
  "lms.grades",
  "lms.courses",
] as const;

export type AnalyticsTopic = (typeof ANALYTICS_TOPICS)[number];

// ---- Outbound payload types (docs/03_architecture/events.md §4) ----

export interface RecommendationItem {
  material_id: string;
  topic_id: string;
  reason: string;
}

export interface GroupRiskItem {
  student_id: string;
  reason: "quiz_average_below_60" | "overdue_assignments" | "quiz_average_below_60_and_overdue_assignments";
  quiz_average: number | null;
  scored_quizzes: number;
  overdue_required: number;
}

export interface GradeSuggestionCriterion {
  criterion_id: string;
  score: number;
  max_score: number;
  reason: string;
}

export interface GradeSuggestionItem {
  target_type: "submission" | "attempt";
  target_id: string;
  rubric_id: string;
  rubric_version: number;
  criteria: GradeSuggestionCriterion[];
  suggested_total: number;
}

export interface AnalyticsEventPayload<TItem> {
  student_id: string | null;
  course_id: string;
  kind: "recommendation" | "group_risk" | "grade_suggestion";
  items: TItem[];
  explanation: string;
}

export interface VariantLeakEvidence {
  quiz_id: string;
  variant_id: string;
  recent_window: {
    from: string;
    to: string;
    students: number;
    pass_rate: number;
  };
  baseline_window: {
    from: string;
    to: string;
    students: number;
    pass_rate: number;
  };
  pass_threshold: number;
  scoring_version: number;
}

export interface VariantLeakRiskPayload {
  risk_id: string;
  target_type: "variant";
  target_id: string;
  score: number;
  level: "low" | "medium" | "high";
  model: { name: string; version: string };
  explanation: string;
  evidence: VariantLeakEvidence;
}
