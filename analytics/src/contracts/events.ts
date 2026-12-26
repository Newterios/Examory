import { z } from "zod";

const isoTimestampSchema = z
  .string()
  .min(1)
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "must be a valid ISO-8601 timestamp",
  });

export const actorRoleSchema = z.enum(["student", "teacher", "admin", "system"]);

export const eventEnvelopeSchema = z.object({
  event_id: z.string().min(1).max(128),
  event_type: z.string().min(1).max(128),
  version: z.number().int().positive(),
  occurred_at: isoTimestampSchema,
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
  payload: z.record(z.unknown()),
});

export type EventEnvelope = z.infer<typeof eventEnvelopeSchema>;

// ---- Inbound payload schemas (docs/03_architecture/events.md v0.2) ----

export const quizStartedPayloadSchema = z.object({
  attempt_id: z.string().min(1),
  quiz_id: z.string().min(1),
  variant_id: z.string().min(1),
  question_count: z.number().int().positive(),
  time_limit_sec: z.number().int().positive(),
  exam_session_id: z.string().min(1).nullable().optional(),
});

export const quizAnsweredPayloadSchema = z.object({
  attempt_id: z.string().min(1),
  question_id: z.string().min(1),
  question_index: z.number().int().nonnegative(),
  answer_hash: z.string().min(1),
  is_change: z.boolean(),
  time_since_shown_ms: z.number().nonnegative(),
  time_since_attempt_start_ms: z.number().nonnegative(),
});

export const quizSubmittedPayloadSchema = z.object({
  attempt_id: z.string().min(1),
  quiz_id: z.string().min(1),
  variant_id: z.string().min(1),
  score: z.number().nonnegative(),
  max_score: z.number().nonnegative(),
  duration_ms: z.number().nonnegative(),
  answers_changed: z.number().int().nonnegative().optional(),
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
  submitted_at: isoTimestampSchema,
  deadline_at: isoTimestampSchema,
});

export const submissionUpdatedPayloadSchema = submissionCreatedPayloadSchema.partial({
  attempt: true,
  kind: true,
  submitted_at: true,
  deadline_at: true,
}).extend({
  submission_id: z.string().min(1),
  assignment_id: z.string().min(1),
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
  student_id: z.string().min(1).optional(),
});

export const riskReviewedPayloadSchema = z.object({
  risk_id: z.string().min(1),
  target_type: z.string().min(1),
  target_id: z.string().min(1),
  decision: z.enum(["confirmed", "dismissed"]),
  reviewed_by: z.string().min(1),
  comment: z.string(),
});

export const materialViewedPayloadSchema = z.object({
  material_id: z.string().min(1),
  module_id: z.string().min(1),
  view_duration_ms: z.number().nonnegative(),
  completed: z.boolean(),
});

export const courseEventPayloadSchema = z.object({
  course_id: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
});

export const assignmentPublishedPayloadSchema = z.object({
  assignment_id: z.string().min(1),
  title: z.string().min(1).optional(),
  deadline_at: isoTimestampSchema.optional(),
});

export const INBOUND_PAYLOAD_SCHEMAS: Record<string, z.ZodTypeAny> = {
  "quiz.started": quizStartedPayloadSchema,
  "quiz.answered": quizAnsweredPayloadSchema,
  "quiz.submitted": quizSubmittedPayloadSchema,
  "submission.created": submissionCreatedPayloadSchema,
  "submission.updated": submissionUpdatedPayloadSchema,
  "file.uploaded": fileUploadedPayloadSchema,
  "grade.assigned": gradeAssignedPayloadSchema,
  "risk.reviewed": riskReviewedPayloadSchema,
  "material.viewed": materialViewedPayloadSchema,
  "course.created": courseEventPayloadSchema,
  "course.updated": courseEventPayloadSchema,
  "assignment.published": assignmentPublishedPayloadSchema,
};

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
