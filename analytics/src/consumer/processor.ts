import {
  eventEnvelopeSchema,
  gradeAssignedPayloadSchema,
  INBOUND_PAYLOAD_SCHEMAS,
  materialViewedPayloadSchema,
  quizStartedPayloadSchema,
  quizSubmittedPayloadSchema,
  riskReviewedPayloadSchema,
  submissionCreatedPayloadSchema,
  type EventEnvelope,
} from "../contracts/events.js";
import {
  StoreError,
  type AnalyticsStore,
  type MessageMetadata,
} from "../store/types.js";

export type ProcessOutcome =
  | { status: "processed"; event_id: string; event_type: string }
  | { status: "duplicate"; event_id: string; event_type: string }
  | { status: "ignored"; event_id: string; event_type: string }
  | { status: "rejected"; reason: string };

function extractEventId(parsed: unknown): string | null {
  if (typeof parsed !== "object" || parsed === null || !("event_id" in parsed)) {
    return null;
  }
  const value = (parsed as Record<string, unknown>).event_id;
  return typeof value === "string" && value.length > 0 ? value : null;
}

export class EventProcessor {
  constructor(private readonly store: AnalyticsStore) {}

  private async callStore<T>(operation: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof StoreError) {
        throw err;
      }
      throw new StoreError(`store operation failed (${operation})`, { cause: err });
    }
  }

  private async reject(
    topic: string,
    meta: MessageMetadata,
    eventId: string | null,
    reason: string,
    rawValue: string,
    rejectedAt: string,
  ): Promise<ProcessOutcome> {
    const inserted = await this.callStore("recordRejectedEvent", () =>
      this.store.recordRejectedEvent({
        topic,
        partition: meta.partition,
        offset: meta.offset,
        key: meta.key,
        event_id: eventId,
        reason,
        raw_value: rawValue,
        rejected_at: rejectedAt,
      }),
    );
    if (inserted) {
      await this.callStore("recordTopicStat", () =>
        this.store.recordTopicStat(topic, "rejected", rejectedAt),
      );
    }
    return { status: "rejected", reason };
  }

  async processRawMessage(
    topic: string,
    rawValue: string,
    meta: MessageMetadata,
  ): Promise<ProcessOutcome> {
    const nowIso = new Date().toISOString();
    let eventId: string | null = null;

    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawValue);
      } catch (err) {
        if (err instanceof SyntaxError) {
          return await this.reject(topic, meta, null, "invalid_json", rawValue, nowIso);
        }
        throw err;
      }

      eventId = extractEventId(parsed);

      const envelopeResult = eventEnvelopeSchema.safeParse(parsed);
      if (!envelopeResult.success) {
        const firstIssue = envelopeResult.error.issues[0];
        const path = firstIssue?.path.length ? `${firstIssue.path.join(".")}: ` : "";
        const reason = `invalid_envelope: ${path}${firstIssue?.message ?? "schema mismatch"}`;
        return await this.reject(topic, meta, eventId, reason, rawValue, nowIso);
      }

      const envelope = envelopeResult.data;
      eventId = envelope.event_id;

      const payloadSchema = INBOUND_PAYLOAD_SCHEMAS.get(envelope.event_type);
      if (!payloadSchema) {
        // Unknown or uncontracted event types (including submission.updated)
        // are acknowledged without inventing defaults or blocking the partition.
        const inserted = await this.callStore("markEventProcessed", () =>
          this.store.markEventProcessed(
            envelope.event_id,
            envelope.event_type,
            topic,
            envelope.occurred_at,
          ),
        );
        if (!inserted) {
          await this.callStore("recordTopicStat", () =>
            this.store.recordTopicStat(topic, "duplicate", envelope.occurred_at),
          );
          return {
            status: "duplicate",
            event_id: envelope.event_id,
            event_type: envelope.event_type,
          };
        }
        await this.callStore("recordTopicStat", () =>
          this.store.recordTopicStat(topic, "processed", envelope.occurred_at),
        );
        return {
          status: "ignored",
          event_id: envelope.event_id,
          event_type: envelope.event_type,
        };
      }

      const payloadResult = payloadSchema.safeParse(envelope.payload);
      if (!payloadResult.success) {
        const firstIssue = payloadResult.error.issues[0];
        const path = firstIssue?.path.length ? `${firstIssue.path.join(".")}: ` : "";
        const reason = `invalid_payload(${envelope.event_type}): ${path}${firstIssue?.message ?? "schema mismatch"}`;
        return await this.reject(topic, meta, eventId, reason, rawValue, nowIso);
      }

      const alreadyProcessed = await this.callStore("hasProcessedEvent", () =>
        this.store.hasProcessedEvent(envelope.event_id),
      );
      if (alreadyProcessed) {
        await this.callStore("recordTopicStat", () =>
          this.store.recordTopicStat(topic, "duplicate", envelope.occurred_at),
        );
        return {
          status: "duplicate",
          event_id: envelope.event_id,
          event_type: envelope.event_type,
        };
      }

      // Apply idempotent projections before recording event_id so a transient
      // store error allows safe Kafka redelivery instead of silent data loss.
      await this.applyEvent(envelope);
      const inserted = await this.callStore("markEventProcessed", () =>
        this.store.markEventProcessed(
          envelope.event_id,
          envelope.event_type,
          topic,
          envelope.occurred_at,
        ),
      );
      if (!inserted) {
        await this.callStore("recordTopicStat", () =>
          this.store.recordTopicStat(topic, "duplicate", envelope.occurred_at),
        );
        return {
          status: "duplicate",
          event_id: envelope.event_id,
          event_type: envelope.event_type,
        };
      }
      await this.callStore("recordTopicStat", () =>
        this.store.recordTopicStat(topic, "processed", envelope.occurred_at),
      );
      return {
        status: "processed",
        event_id: envelope.event_id,
        event_type: envelope.event_type,
      };
    } catch (err) {
      if (err instanceof StoreError) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      return await this.reject(
        topic,
        meta,
        eventId,
        `processing_error: ${message}`,
        rawValue,
        nowIso,
      );
    }
  }

  private async applyEvent(envelope: EventEnvelope): Promise<void> {
    switch (envelope.event_type) {
      case "quiz.started": {
        const p = quizStartedPayloadSchema.parse(envelope.payload);
        await this.callStore("upsertQuizAttemptStarted", () =>
          this.store.upsertQuizAttemptStarted({
            attempt_id: p.attempt_id,
            quiz_id: p.quiz_id,
            variant_id: p.variant_id,
            student_id: envelope.actor.user_id,
            course_id: envelope.context.course_id,
            group_id: envelope.context.group_id,
            question_count: p.question_count,
            time_limit_sec: p.time_limit_sec,
            started_at: envelope.occurred_at,
          }),
        );
        return;
      }
      case "quiz.answered": {
        // Privacy (NFR-9): validate and deduplicate quiz.answered events,
        // but do not persist answer rows because nothing in analytics reads them.
        return;
      }
      case "quiz.submitted": {
        const p = quizSubmittedPayloadSchema.parse(envelope.payload);
        await this.callStore("upsertQuizAttemptSubmitted", () =>
          this.store.upsertQuizAttemptSubmitted({
            attempt_id: p.attempt_id,
            quiz_id: p.quiz_id,
            variant_id: p.variant_id,
            student_id: envelope.actor.user_id,
            course_id: envelope.context.course_id,
            group_id: envelope.context.group_id,
            score: p.score,
            max_score: p.max_score,
            duration_ms: p.duration_ms,
            answers_changed: p.answers_changed,
            scoring_version: p.scoring_version ?? null,
            submitted_at: envelope.occurred_at,
          }),
        );
        return;
      }
      case "submission.created": {
        const p = submissionCreatedPayloadSchema.parse(envelope.payload);
        // Lateness rule: submitted_at > deadline_at; equality is on time.
        const isLate = Date.parse(p.submitted_at) > Date.parse(p.deadline_at);
        await this.callStore("upsertSubmission", () =>
          this.store.upsertSubmission({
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
          }),
        );
        return;
      }
      case "grade.assigned": {
        const p = gradeAssignedPayloadSchema.parse(envelope.payload);
        // The event contract has no student_id; keep student_id null until T-031/T-110.
        await this.callStore("upsertGrade", () =>
          this.store.upsertGrade({
            target_type: p.target_type,
            target_id: p.target_id,
            student_id: null,
            course_id: envelope.context.course_id,
            group_id: envelope.context.group_id,
            grade: p.grade,
            max_grade: p.max_grade,
            rubric_id: p.rubric_id ?? null,
            rubric_version: p.rubric_version ?? null,
            graded_by: p.graded_by,
            occurred_at: envelope.occurred_at,
          }),
        );
        return;
      }
      case "risk.reviewed": {
        const p = riskReviewedPayloadSchema.parse(envelope.payload);
        // Privacy (NFR-9): do not persist risk.reviewed comment text.
        await this.callStore("upsertRiskReview", () =>
          this.store.upsertRiskReview({
            risk_id: p.risk_id,
            target_type: p.target_type,
            target_id: p.target_id,
            decision: p.decision,
            reviewed_by: p.reviewed_by,
            course_id: envelope.context.course_id,
            group_id: envelope.context.group_id,
            occurred_at: envelope.occurred_at,
          }),
        );
        return;
      }
      case "material.viewed": {
        const p = materialViewedPayloadSchema.parse(envelope.payload);
        const courseId = envelope.context.course_id;
        if (!p.completed || !courseId) {
          return;
        }
        await this.callStore("recordMaterialCompletion", () =>
          this.store.recordMaterialCompletion({
            student_id: envelope.actor.user_id,
            course_id: courseId,
            material_id: p.material_id,
            module_id: p.module_id,
            completed_at: envelope.occurred_at,
            last_view_duration_ms: p.view_duration_ms,
          }),
        );
        return;
      }
      default:
        return;
    }
  }
}
