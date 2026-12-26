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
  submissionUpdatedPayloadSchema,
  type EventEnvelope,
} from "../contracts/events.js";
import type { AnalyticsStore } from "../store/types.js";

export type ProcessOutcome =
  | { status: "processed"; event_id: string; event_type: string }
  | { status: "duplicate"; event_id: string; event_type: string }
  | { status: "ignored"; event_id: string; event_type: string }
  | { status: "rejected"; reason: string };

function capExcerpt(raw: string): string {
  return raw.length > 500 ? raw.slice(0, 500) : raw;
}

export class EventProcessor {
  constructor(private readonly store: AnalyticsStore) {}

  async processRawMessage(topic: string, rawValue: string): Promise<ProcessOutcome> {
    const nowIso = new Date().toISOString();

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawValue);
    } catch {
      await this.store.recordRejectedEvent({
        topic,
        reason: "invalid_json",
        excerpt: capExcerpt(rawValue),
        rejected_at: nowIso,
      });
      await this.store.recordTopicStat(topic, "rejected", nowIso);
      return { status: "rejected", reason: "invalid_json" };
    }

    const envelopeResult = eventEnvelopeSchema.safeParse(parsed);
    if (!envelopeResult.success) {
      const reason = `invalid_envelope: ${envelopeResult.error.issues[0]?.message ?? "schema mismatch"}`;
      await this.store.recordRejectedEvent({
        topic,
        reason,
        excerpt: capExcerpt(rawValue),
        rejected_at: nowIso,
      });
      await this.store.recordTopicStat(topic, "rejected", nowIso);
      return { status: "rejected", reason };
    }

    const envelope = envelopeResult.data;
    const payloadSchema = INBOUND_PAYLOAD_SCHEMAS[envelope.event_type];
    if (!payloadSchema) {
      // Unknown event types are acknowledged without blocking the partition.
      const inserted = await this.store.markEventProcessed(
        envelope.event_id,
        envelope.event_type,
        topic,
        envelope.occurred_at,
      );
      if (!inserted) {
        await this.store.recordTopicStat(topic, "duplicate", envelope.occurred_at);
        return {
          status: "duplicate",
          event_id: envelope.event_id,
          event_type: envelope.event_type,
        };
      }
      await this.store.recordTopicStat(topic, "processed", envelope.occurred_at);
      return {
        status: "ignored",
        event_id: envelope.event_id,
        event_type: envelope.event_type,
      };
    }

    const payloadResult = payloadSchema.safeParse(envelope.payload);
    if (!payloadResult.success) {
      const reason = `invalid_payload(${envelope.event_type}): ${payloadResult.error.issues[0]?.message ?? "schema mismatch"}`;
      await this.store.recordRejectedEvent({
        topic,
        reason,
        excerpt: capExcerpt(rawValue),
        rejected_at: nowIso,
      });
      await this.store.recordTopicStat(topic, "rejected", nowIso);
      return { status: "rejected", reason };
    }

    if (await this.store.hasProcessedEvent(envelope.event_id)) {
      await this.store.recordTopicStat(topic, "duplicate", envelope.occurred_at);
      return {
        status: "duplicate",
        event_id: envelope.event_id,
        event_type: envelope.event_type,
      };
    }

    // Apply idempotent projections before recording event_id so a transient
    // store error allows safe Kafka redelivery instead of silent data loss.
    await this.applyEvent(envelope);
    const inserted = await this.store.markEventProcessed(
      envelope.event_id,
      envelope.event_type,
      topic,
      envelope.occurred_at,
    );
    if (!inserted) {
      await this.store.recordTopicStat(topic, "duplicate", envelope.occurred_at);
      return {
        status: "duplicate",
        event_id: envelope.event_id,
        event_type: envelope.event_type,
      };
    }
    await this.store.recordTopicStat(topic, "processed", envelope.occurred_at);
    return {
      status: "processed",
      event_id: envelope.event_id,
      event_type: envelope.event_type,
    };
  }

  private async applyEvent(envelope: EventEnvelope): Promise<void> {
    switch (envelope.event_type) {
      case "quiz.started": {
        const p = quizStartedPayloadSchema.parse(envelope.payload);
        await this.store.upsertQuizAttemptStarted({
          attempt_id: p.attempt_id,
          quiz_id: p.quiz_id,
          variant_id: p.variant_id,
          student_id: envelope.actor.user_id,
          course_id: envelope.context.course_id,
          group_id: envelope.context.group_id,
          question_count: p.question_count,
          time_limit_sec: p.time_limit_sec,
          started_at: envelope.occurred_at,
        });
        return;
      }
      case "quiz.answered": {
        const p = quizAnsweredPayloadSchema.parse(envelope.payload);
        await this.store.recordQuizAnswer({
          event_id: envelope.event_id,
          attempt_id: p.attempt_id,
          question_id: p.question_id,
          question_index: p.question_index,
          answer_hash: p.answer_hash,
          is_change: p.is_change,
          time_since_shown_ms: p.time_since_shown_ms,
          time_since_attempt_start_ms: p.time_since_attempt_start_ms,
          student_id: envelope.actor.user_id,
          course_id: envelope.context.course_id,
          group_id: envelope.context.group_id,
          occurred_at: envelope.occurred_at,
        });
        return;
      }
      case "quiz.submitted": {
        const p = quizSubmittedPayloadSchema.parse(envelope.payload);
        await this.store.upsertQuizAttemptSubmitted({
          attempt_id: p.attempt_id,
          quiz_id: p.quiz_id,
          variant_id: p.variant_id,
          student_id: envelope.actor.user_id,
          course_id: envelope.context.course_id,
          group_id: envelope.context.group_id,
          score: p.score,
          max_score: p.max_score,
          duration_ms: p.duration_ms,
          answers_changed: p.answers_changed ?? 0,
          scoring_version: p.scoring_version ?? 1,
          submitted_at: envelope.occurred_at,
        });
        return;
      }
      case "submission.created": {
        const p = submissionCreatedPayloadSchema.parse(envelope.payload);
        // Lateness rule: submitted_at > deadline_at; equality is on time.
        const isLate = Date.parse(p.submitted_at) > Date.parse(p.deadline_at);
        await this.store.upsertSubmission({
          submission_id: p.submission_id,
          assignment_id: p.assignment_id,
          student_id: envelope.actor.user_id,
          course_id: envelope.context.course_id,
          group_id: envelope.context.group_id,
          attempt: p.attempt,
          kind: p.kind,
          submitted_at: p.submitted_at,
          deadline_at: p.deadline_at,
          is_late: isLate,
          updated_at: envelope.occurred_at,
        });
        return;
      }
      case "submission.updated": {
        const p = submissionUpdatedPayloadSchema.parse(envelope.payload);
        const submittedAt = p.submitted_at ?? envelope.occurred_at;
        const deadlineAt = p.deadline_at ?? envelope.occurred_at;
        const isLate = p.deadline_at
          ? Date.parse(submittedAt) > Date.parse(deadlineAt)
          : false;
        await this.store.upsertSubmission({
          submission_id: p.submission_id,
          assignment_id: p.assignment_id,
          student_id: envelope.actor.user_id,
          course_id: envelope.context.course_id,
          group_id: envelope.context.group_id,
          attempt: p.attempt ?? 1,
          kind: p.kind ?? "file",
          submitted_at: submittedAt,
          deadline_at: deadlineAt,
          is_late: isLate,
          updated_at: envelope.occurred_at,
        });
        return;
      }
      case "grade.assigned": {
        const p = gradeAssignedPayloadSchema.parse(envelope.payload);
        await this.store.upsertGrade({
          target_type: p.target_type,
          target_id: p.target_id,
          student_id: p.student_id ?? null,
          course_id: envelope.context.course_id,
          group_id: envelope.context.group_id,
          grade: p.grade,
          max_grade: p.max_grade,
          rubric_id: p.rubric_id ?? null,
          rubric_version: p.rubric_version ?? null,
          graded_by: p.graded_by,
          occurred_at: envelope.occurred_at,
        });
        return;
      }
      case "risk.reviewed": {
        const p = riskReviewedPayloadSchema.parse(envelope.payload);
        await this.store.upsertRiskReview({
          risk_id: p.risk_id,
          target_type: p.target_type,
          target_id: p.target_id,
          decision: p.decision,
          reviewed_by: p.reviewed_by,
          comment: p.comment,
          course_id: envelope.context.course_id,
          group_id: envelope.context.group_id,
          occurred_at: envelope.occurred_at,
        });
        return;
      }
      case "material.viewed": {
        const p = materialViewedPayloadSchema.parse(envelope.payload);
        if (!p.completed || !envelope.context.course_id) {
          return;
        }
        await this.store.recordMaterialCompletion({
          student_id: envelope.actor.user_id,
          course_id: envelope.context.course_id,
          material_id: p.material_id,
          module_id: p.module_id,
          completed_at: envelope.occurred_at,
          last_view_duration_ms: p.view_duration_ms,
        });
        return;
      }
      default:
        return;
    }
  }
}
