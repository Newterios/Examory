import { describe, expect, it } from "vitest";
import {
  eventEnvelopeSchema,
  gradeAssignedPayloadSchema,
  INBOUND_PAYLOAD_SCHEMAS,
  materialViewedPayloadSchema,
  quizAnsweredPayloadSchema,
  quizStartedPayloadSchema,
  quizSubmittedPayloadSchema,
  riskReviewedPayloadSchema,
  submissionCreatedPayloadSchema,
} from "../contracts/events.js";

// Note: docs/03_architecture/schemas/ is not on main yet; it arrives with T-008 (PR #31).
// These examples match docs/03_architecture/events.md v0.2 and the JSON Schemas inspected
// read-only on origin/LMS-38-m4-quiz-core:docs/03_architecture/schemas/.

const UUID_V7 = "018f3a2e-7c1b-7d6e-9a3f-4d2c1b0a9e8f";
const SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

function baseEnvelope(eventType: string, producer: string, role: string, payload: Record<string, unknown>) {
  return {
    event_id: UUID_V7,
    event_type: eventType,
    version: 1,
    occurred_at: "2026-11-03T10:15:42.317Z",
    producer,
    actor: { user_id: "u_123", role },
    context: { course_id: "c_10", group_id: "g_5", session_id: "s_77" },
    payload,
  };
}

describe("Event contract schemas (events.md v0.2 / PR #31 alignment)", () => {
  it("accepts valid v1 examples for all active inbound events", () => {
    const cases = [
      {
        env: baseEnvelope("quiz.started", "quizzes", "student", {
          attempt_id: "att_88",
          quiz_id: "q_7",
          variant_id: "v_3",
          question_count: 20,
          time_limit_sec: 1800,
          exam_session_id: "s_77",
        }),
        schema: quizStartedPayloadSchema,
      },
      {
        env: baseEnvelope("quiz.started", "quizzes", "student", {
          attempt_id: "att_89",
          quiz_id: "q_7",
          variant_id: "v_3",
          question_count: 20,
          time_limit_sec: 1800,
          exam_session_id: null,
        }),
        schema: quizStartedPayloadSchema,
      },
      {
        env: baseEnvelope("quiz.answered", "quizzes", "student", {
          attempt_id: "att_88",
          question_id: "qst_15",
          question_index: 4,
          answer_hash: SHA256,
          is_change: false,
          time_since_shown_ms: 8420,
          time_since_attempt_start_ms: 215300,
        }),
        schema: quizAnsweredPayloadSchema,
      },
      {
        env: baseEnvelope("quiz.submitted", "quizzes", "student", {
          attempt_id: "att_88",
          quiz_id: "q_7",
          variant_id: "v_3",
          score: 17,
          max_score: 20,
          duration_ms: 1012000,
          answers_changed: 3,
          reason: "submitted",
        }),
        schema: quizSubmittedPayloadSchema,
      },
      {
        env: baseEnvelope("quiz.submitted", "quizzes", "student", {
          attempt_id: "att_89",
          quiz_id: "q_7",
          variant_id: "v_3",
          score: 17,
          max_score: 20,
          duration_ms: 1012000,
          answers_changed: 3,
          scoring_version: 2,
        }),
        schema: quizSubmittedPayloadSchema,
      },
      {
        env: baseEnvelope("submission.created", "assignments", "student", {
          submission_id: "sub_501",
          assignment_id: "a_42",
          attempt: 1,
          kind: "file",
          language: "en",
          text_ref: "minio://submissions/sub_501/extracted.txt",
          files: [
            { file_id: "f_9", name: "report.docx", size: 182340, sha256: SHA256 },
          ],
          submitted_at: "2026-11-03T10:14:00Z",
          deadline_at: "2026-11-03T23:59:00+05:00",
        }),
        schema: submissionCreatedPayloadSchema,
      },
      {
        env: baseEnvelope("grade.assigned", "grading", "teacher", {
          target_type: "submission",
          target_id: "sub_501",
          grade: 85,
          max_grade: 100,
          rubric_id: "rub_3",
          rubric_version: 2,
          rubric_scores: [{ criterion_id: "r_1", score: 20 }],
          graded_by: "u_7",
        }),
        schema: gradeAssignedPayloadSchema,
      },
      {
        env: baseEnvelope("risk.reviewed", "grading", "teacher", {
          risk_id: "risk_301",
          target_type: "submission",
          target_id: "sub_501",
          decision: "confirmed",
          reviewed_by: "u_7",
          comment: "reviewed by teacher",
        }),
        schema: riskReviewedPayloadSchema,
      },
      {
        env: baseEnvelope("material.viewed", "courses", "student", {
          material_id: "m_12",
          module_id: "mod_3",
          view_duration_ms: 94000,
          completed: true,
        }),
        schema: materialViewedPayloadSchema,
      },
    ];

    for (const c of cases) {
      expect(eventEnvelopeSchema.safeParse(c.env).success, c.env.event_type).toBe(true);
      expect(c.schema.safeParse(c.env.payload).success, c.env.event_type).toBe(true);
    }
  });

  it("rejects envelope version != 1, non-UUIDv7 event_id, and non-RFC-3339 timestamps", () => {
    const valid = baseEnvelope("quiz.submitted", "quizzes", "student", {});

    for (const version of [0, 2, "1", null]) {
      expect(eventEnvelopeSchema.safeParse({ ...valid, version }).success).toBe(false);
    }

    for (const event_id of [
      "evt-1",
      "550e8400-e29b-41d4-a716-446655440000", // UUIDv4
      "018f3a2e-7c1b-7d6e-0a3f-4d2c1b0a9e8f", // invalid variant nibble
      "018f3a2e-7c1b-6d6e-9a3f-4d2c1b0a9e8f", // UUIDv6
    ]) {
      expect(eventEnvelopeSchema.safeParse({ ...valid, event_id }).success, event_id).toBe(false);
    }

    // Uppercase UUIDv7 is accepted (case-insensitive check).
    expect(
      eventEnvelopeSchema.safeParse({ ...valid, event_id: UUID_V7.toUpperCase() }).success,
    ).toBe(true);

    for (const occurred_at of [
      "2026-11-03T10:15:42", // missing timezone offset
      "2026-11-03 10:15:42Z", // space separator
      "2026-11-03", // date only
      "2026-02-30T10:00:00Z", // invalid calendar date
      "not-a-date",
      "2026-11-03T10:15:42+25:00", // invalid offset
    ]) {
      expect(eventEnvelopeSchema.safeParse({ ...valid, occurred_at }).success, occurred_at).toBe(
        false,
      );
    }

    for (const occurred_at of [
      "2026-11-03T10:15:42.317Z",
      "2026-11-03T10:15:42Z",
      "2026-11-03T15:15:42+05:00",
      "2026-11-03T05:15:42-05:00",
    ]) {
      expect(eventEnvelopeSchema.safeParse({ ...valid, occurred_at }).success, occurred_at).toBe(
        true,
      );
    }
  });

  it("removes student_id from grade.assigned and submission.updated from inbound schemas", () => {
    expect("student_id" in gradeAssignedPayloadSchema.shape).toBe(false);
    expect(INBOUND_PAYLOAD_SCHEMAS.has("submission.updated")).toBe(false);
  });

  it("enforces PR #31 payload constraints on quiz and risk events", () => {
    expect(
      quizAnsweredPayloadSchema.safeParse({
        attempt_id: "att_88",
        question_id: "qst_15",
        question_index: 0,
        answer_hash: "not-a-sha256",
        is_change: false,
        time_since_shown_ms: 100,
        time_since_attempt_start_ms: 200,
      }).success,
    ).toBe(false);

    expect(
      quizSubmittedPayloadSchema.safeParse({
        attempt_id: "att_88",
        quiz_id: "q_7",
        variant_id: "v_3",
        score: 0,
        max_score: 0,
        duration_ms: 100,
        answers_changed: 0,
      }).success,
    ).toBe(false);

    expect(
      quizSubmittedPayloadSchema.safeParse({
        attempt_id: "att_88",
        quiz_id: "q_7",
        variant_id: "v_3",
        score: 1,
        max_score: 2,
        duration_ms: 100,
      }).success,
    ).toBe(false);

    expect(
      riskReviewedPayloadSchema.safeParse({
        risk_id: "risk_301",
        target_type: "unknown_target",
        target_id: "sub_501",
        decision: "confirmed",
        reviewed_by: "u_7",
        comment: "",
      }).success,
    ).toBe(false);

    expect(
      riskReviewedPayloadSchema.safeParse({
        risk_id: "risk_301",
        target_type: "submission",
        target_id: "sub_501",
        decision: "confirmed",
        reviewed_by: "u_7",
        comment: "c".repeat(2001),
      }).success,
    ).toBe(false);
  });
});
