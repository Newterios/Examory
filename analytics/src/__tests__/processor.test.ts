import { describe, expect, it, vi } from "vitest";
import { EventProcessor } from "../consumer/processor.js";
import { INBOUND_PAYLOAD_SCHEMAS } from "../contracts/events.js";
import { MemoryAnalyticsStore } from "../store/memoryStore.js";
import {
  StoreError,
  type MessageMetadata,
  type RiskReviewRecord,
} from "../store/types.js";

const EVT_1 = "018f3a2e-7c1b-7d6e-9a3f-4d2c1b0a9e01";
const EVT_2 = "018f3a2e-7c1b-7d6e-9a3f-4d2c1b0a9e02";
const EVT_3 = "018f3a2e-7c1b-7d6e-9a3f-4d2c1b0a9e03";
const EVT_4 = "018f3a2e-7c1b-7d6e-9a3f-4d2c1b0a9e04";
const SHA256 = "a".repeat(64);

function meta(overrides: Partial<MessageMetadata> = {}): MessageMetadata {
  return {
    partition: overrides.partition ?? 0,
    offset: overrides.offset ?? "1",
    key: overrides.key === undefined ? "stu-1" : overrides.key,
  };
}

function envelope(
  overrides: Partial<{
    event_id: string;
    event_type: string;
    version: number;
    occurred_at: string;
    producer: string;
    user_id: string;
    role: string;
    course_id: string | null;
    group_id: string | null;
    payload: Record<string, unknown>;
  }>,
): string {
  return JSON.stringify({
    event_id: overrides.event_id ?? EVT_1,
    event_type: overrides.event_type ?? "quiz.submitted",
    version: overrides.version ?? 1,
    occurred_at: overrides.occurred_at ?? "2026-12-20T10:00:00.000Z",
    producer: overrides.producer ?? "quizzes",
    actor: {
      user_id: overrides.user_id ?? "stu-1",
      role: overrides.role ?? "student",
    },
    context: {
      course_id: overrides.course_id === undefined ? "c_10" : overrides.course_id,
      group_id: overrides.group_id === undefined ? "g_1" : overrides.group_id,
      session_id: null,
    },
    payload: overrides.payload ?? {},
  });
}

describe("EventProcessor (T-024 Part 1)", () => {
  it("deduplicates repeated event_id deliveries without double-counting", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    const raw = envelope({
      event_id: EVT_1,
      event_type: "quiz.submitted",
      payload: {
        attempt_id: "att-1",
        quiz_id: "q_1",
        variant_id: "v_1",
        score: 8,
        max_score: 10,
        duration_ms: 120_000,
        answers_changed: 2,
      },
    });

    const first = await processor.processRawMessage("lms.quizzes", raw, meta({ offset: "10" }));
    const second = await processor.processRawMessage("lms.quizzes", raw, meta({ offset: "11" }));

    expect(first.status).toBe("processed");
    expect(second.status).toBe("duplicate");

    const attempts = await store.getQuizAttempts({ student_id: "stu-1" });
    expect(attempts).toHaveLength(1);
    expect(attempts[0]?.score).toBe(8);
    expect(attempts[0]?.scoring_version).toBeNull();

    const stats = await store.getTopicStatuses();
    expect(stats[0]).toMatchObject({
      topic: "lms.quizzes",
      processed_count: 1,
      duplicate_count: 1,
      rejected_count: 0,
    });
  });

  it("handles out-of-order quiz.started arriving after quiz.submitted without regressing status", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: EVT_1,
        event_type: "quiz.submitted",
        occurred_at: "2026-12-20T10:15:00.000Z",
        payload: {
          attempt_id: "att-ooo",
          quiz_id: "q_1",
          variant_id: "v_1",
          score: 7,
          max_score: 10,
          duration_ms: 900_000,
          answers_changed: 1,
          scoring_version: 3,
        },
      }),
      meta({ offset: "1" }),
    );

    await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: EVT_2,
        event_type: "quiz.started",
        occurred_at: "2026-12-20T10:00:00.000Z",
        payload: {
          attempt_id: "att-ooo",
          quiz_id: "q_1",
          variant_id: "v_1",
          question_count: 10,
          time_limit_sec: 1800,
          exam_session_id: null,
        },
      }),
      meta({ offset: "2" }),
    );

    const [attempt] = await store.getQuizAttempts({ student_id: "stu-1" });
    expect(attempt?.status).toBe("submitted");
    expect(attempt?.score).toBe(7);
    expect(attempt?.question_count).toBe(10);
    expect(attempt?.scoring_version).toBe(3);
  });

  it("keeps scoring_version null for quiz.started and quiz.submitted without scoring_version", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: EVT_1,
        event_type: "quiz.started",
        payload: {
          attempt_id: "att-nover",
          quiz_id: "q_1",
          variant_id: "v_1",
          question_count: 10,
          time_limit_sec: 1800,
          exam_session_id: null,
        },
      }),
      meta({ offset: "1" }),
    );

    const [started] = await store.getQuizAttempts({ student_id: "stu-1" });
    expect(started?.scoring_version).toBeNull();

    await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: EVT_2,
        event_type: "quiz.submitted",
        occurred_at: "2026-12-20T10:15:00.000Z",
        payload: {
          attempt_id: "att-nover",
          quiz_id: "q_1",
          variant_id: "v_1",
          score: 7,
          max_score: 10,
          duration_ms: 900_000,
          answers_changed: 0,
        },
      }),
      meta({ offset: "2" }),
    );

    const [submitted] = await store.getQuizAttempts({ student_id: "stu-1" });
    expect(submitted?.scoring_version).toBeNull();
  });

  it("treats submitted_at === deadline_at as on time and > as late", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    await processor.processRawMessage(
      "lms.submissions",
      envelope({
        event_id: EVT_1,
        event_type: "submission.created",
        producer: "assignments",
        payload: {
          submission_id: "sub-ontime",
          assignment_id: "a_1",
          attempt: 1,
          kind: "file",
          submitted_at: "2026-12-20T18:00:00.000Z",
          deadline_at: "2026-12-20T18:00:00.000Z",
        },
      }),
      meta({ offset: "1" }),
    );

    await processor.processRawMessage(
      "lms.submissions",
      envelope({
        event_id: EVT_2,
        event_type: "submission.created",
        producer: "assignments",
        payload: {
          submission_id: "sub-late",
          assignment_id: "a_2",
          attempt: 1,
          kind: "text",
          submitted_at: "2026-12-20T18:00:01.000Z",
          deadline_at: "2026-12-20T18:00:00.000Z",
        },
      }),
      meta({ offset: "2" }),
    );

    const subs = await store.getSubmissions({ student_id: "stu-1" });
    const byId = new Map(subs.map((s) => [s.submission_id, s]));
    expect(byId.get("sub-ontime")?.is_late).toBe(false);
    expect(byId.get("sub-late")?.is_late).toBe(true);
  });

  it("counts repeated completed material.viewed events only once", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    await processor.processRawMessage(
      "lms.courses",
      envelope({
        event_id: EVT_1,
        event_type: "material.viewed",
        producer: "courses",
        payload: {
          material_id: "mat_1",
          module_id: "mod_1",
          view_duration_ms: 40_000,
          completed: true,
        },
      }),
      meta({ offset: "1" }),
    );

    await processor.processRawMessage(
      "lms.courses",
      envelope({
        event_id: EVT_2,
        event_type: "material.viewed",
        producer: "courses",
        payload: {
          material_id: "mat_1",
          module_id: "mod_1",
          view_duration_ms: 80_000,
          completed: true,
        },
      }),
      meta({ offset: "2" }),
    );

    await processor.processRawMessage(
      "lms.courses",
      envelope({
        event_id: EVT_3,
        event_type: "material.viewed",
        producer: "courses",
        payload: {
          material_id: "mat_2",
          module_id: "mod_1",
          view_duration_ms: 5_000,
          completed: false,
        },
      }),
      meta({ offset: "3" }),
    );

    const completions = await store.getMaterialCompletions({
      student_id: "stu-1",
      course_id: "c_10",
    });
    expect(completions).toHaveLength(1);
    expect(completions[0]?.last_view_duration_ms).toBe(80_000);
  });

  it("rejects malformed messages with full raw_value, partition, offset, key, and event_id without aborting", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    const longGarbage = "x".repeat(1200);
    const r1 = await processor.processRawMessage(
      "lms.quizzes",
      `{not json ${longGarbage}`,
      meta({ partition: 2, offset: "41", key: "k-1" }),
    );
    const r2 = await processor.processRawMessage(
      "lms.quizzes",
      envelope({ event_id: EVT_1, version: 2, payload: {} }),
      meta({ partition: 2, offset: "42", key: "k-2" }),
    );
    const r3 = await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: "550e8400-e29b-41d4-a716-446655440000",
        event_type: "quiz.submitted",
        payload: {
          attempt_id: "att-1",
          quiz_id: "q_1",
          variant_id: "v_1",
          score: 8,
          max_score: 10,
          duration_ms: 1000,
          answers_changed: 0,
        },
      }),
      meta({ partition: 2, offset: "43", key: "k-3" }),
    );
    const r4 = await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: EVT_2,
        occurred_at: "2026-12-20T10:00:00",
        event_type: "quiz.submitted",
        payload: {
          attempt_id: "att-1",
          quiz_id: "q_1",
          variant_id: "v_1",
          score: 8,
          max_score: 10,
          duration_ms: 1000,
          answers_changed: 0,
        },
      }),
      meta({ partition: 2, offset: "44", key: null }),
    );
    const r5 = await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: EVT_3,
        event_type: "quiz.submitted",
        payload: { attempt_id: "att-bad" },
      }),
      meta({ partition: 2, offset: "45", key: "k-5" }),
    );

    expect([r1.status, r2.status, r3.status, r4.status, r5.status]).toEqual([
      "rejected",
      "rejected",
      "rejected",
      "rejected",
      "rejected",
    ]);

    // Redelivering the same topic/partition/offset deduplicates the rejected entry.
    await processor.processRawMessage(
      "lms.quizzes",
      `{not json ${longGarbage}`,
      meta({ partition: 2, offset: "41", key: "k-1" }),
    );

    const rejected = await store.getRejectedEvents();
    expect(rejected).toHaveLength(5);
    expect(rejected[0]).toMatchObject({
      topic: "lms.quizzes",
      partition: 2,
      offset: "41",
      key: "k-1",
      event_id: null,
      reason: "invalid_json",
      raw_value: `{not json ${longGarbage}`,
    });
    expect(rejected[0]?.raw_value.length).toBeGreaterThan(1000);
    expect(rejected[1]).toMatchObject({
      partition: 2,
      offset: "42",
      key: "k-2",
      event_id: EVT_1,
    });
    expect(rejected[2]?.event_id).toBe("550e8400-e29b-41d4-a716-446655440000");
    expect(rejected[3]).toMatchObject({
      partition: 2,
      offset: "44",
      key: null,
      event_id: EVT_2,
    });
    expect(rejected[4]?.event_id).toBe(EVT_3);

    const [stats] = await store.getTopicStatuses();
    expect(stats?.rejected_count).toBe(5);

    // Consumption continues normally on the next valid event.
    const next = await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: EVT_4,
        event_type: "quiz.submitted",
        payload: {
          attempt_id: "att-ok",
          quiz_id: "q_1",
          variant_id: "v_1",
          score: 9,
          max_score: 10,
          duration_ms: 10_000,
          answers_changed: 1,
        },
      }),
      meta({ partition: 2, offset: "46", key: "k-6" }),
    );
    expect(next.status).toBe("processed");
  });

  it("rejects non-storage processing errors without aborting consumption", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);
    const parseSpy = vi.spyOn(JSON, "parse").mockImplementationOnce(() => {
      throw new RangeError("unexpected parser crash");
    });

    const outcome = await processor.processRawMessage(
      "lms.quizzes",
      "{}",
      meta({ partition: 1, offset: "99", key: "boom" }),
    );
    parseSpy.mockRestore();

    expect(outcome.status).toBe("rejected");
    const [rejected] = await store.getRejectedEvents();
    expect(rejected?.reason).toContain("processing_error: unexpected parser crash");
    expect(rejected?.partition).toBe(1);
    expect(rejected?.offset).toBe("99");
  });

  it("rethrows storage errors as StoreError instead of rejecting the event", async () => {
    const store = new MemoryAnalyticsStore();
    store.upsertQuizAttemptSubmitted = async () => {
      throw new Error("mongo connection reset");
    };
    const processor = new EventProcessor(store);

    await expect(
      processor.processRawMessage(
        "lms.quizzes",
        envelope({
          event_id: EVT_1,
          event_type: "quiz.submitted",
          payload: {
            attempt_id: "att-db-fail",
            quiz_id: "q_1",
            variant_id: "v_1",
            score: 8,
            max_score: 10,
            duration_ms: 1000,
            answers_changed: 0,
          },
        }),
        meta({ offset: "7" }),
      ),
    ).rejects.toBeInstanceOf(StoreError);

    expect(await store.getRejectedEvents()).toHaveLength(0);
    expect(await store.hasProcessedEvent(EVT_1)).toBe(false);
  });

  it("stores grade.assigned with student_id null even if the event includes student_id", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    const outcome = await processor.processRawMessage(
      "lms.grades",
      envelope({
        event_id: EVT_1,
        event_type: "grade.assigned",
        producer: "grading",
        role: "teacher",
        user_id: "teacher-1",
        payload: {
          target_type: "submission",
          target_id: "sub_501",
          student_id: "should-not-be-stored",
          grade: 85,
          max_grade: 100,
          rubric_id: "rub_3",
          rubric_version: 2,
          graded_by: "teacher-1",
        },
      }),
      meta({ offset: "1" }),
    );

    expect(outcome.status).toBe("processed");
    const grades = await store.getGrades({ course_id: "c_10" });
    expect(grades).toHaveLength(1);
    expect(grades[0]).toMatchObject({
      target_type: "submission",
      target_id: "sub_501",
      student_id: null,
      grade: 85,
      max_grade: 100,
      rubric_id: "rub_3",
      rubric_version: 2,
      graded_by: "teacher-1",
    });
  });

  it("ignores submission.updated without creating or mutating submissions", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    const outcome = await processor.processRawMessage(
      "lms.submissions",
      envelope({
        event_id: EVT_1,
        event_type: "submission.updated",
        producer: "assignments",
        payload: {
          submission_id: "sub_1",
          assignment_id: "a_1",
        },
      }),
      meta({ offset: "1" }),
    );

    expect(outcome.status).toBe("ignored");
    expect(await store.getSubmissions({})).toHaveLength(0);
  });

  it("does not persist quiz.answered rows or risk.reviewed comment text (NFR-9)", async () => {
    const store = new MemoryAnalyticsStore();
    let capturedReview: RiskReviewRecord | undefined;
    const originalUpsertRiskReview = store.upsertRiskReview.bind(store);
    store.upsertRiskReview = async (record) => {
      capturedReview = record;
      await originalUpsertRiskReview(record);
    };
    const processor = new EventProcessor(store);

    const ansOutcome = await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: EVT_1,
        event_type: "quiz.answered",
        payload: {
          attempt_id: "att_88",
          question_id: "qst_15",
          question_index: 4,
          answer_hash: SHA256,
          is_change: false,
          time_since_shown_ms: 8420,
          time_since_attempt_start_ms: 215300,
        },
      }),
      meta({ offset: "1" }),
    );
    expect(ansOutcome.status).toBe("processed");
    expect(await store.hasProcessedEvent(EVT_1)).toBe(true);
    expect("recordQuizAnswer" in store).toBe(false);

    const revOutcome = await processor.processRawMessage(
      "lms.grades",
      envelope({
        event_id: EVT_2,
        event_type: "risk.reviewed",
        producer: "grading",
        role: "teacher",
        user_id: "u_7",
        payload: {
          risk_id: "risk_301",
          target_type: "submission",
          target_id: "sub_501",
          decision: "dismissed",
          reviewed_by: "u_7",
          comment: "private student explanation",
        },
      }),
      meta({ offset: "2" }),
    );
    expect(revOutcome.status).toBe("processed");
    expect(capturedReview).toBeDefined();
    expect(Object.hasOwn(capturedReview!, "comment")).toBe(false);
    expect(capturedReview).toMatchObject({
      risk_id: "risk_301",
      target_type: "submission",
      target_id: "sub_501",
      decision: "dismissed",
      reviewed_by: "u_7",
    });
  });

  it("uses a Map for payload schemas and rejects prototype-property event_types without stopping consumption", async () => {
    expect(INBOUND_PAYLOAD_SCHEMAS).toBeInstanceOf(Map);
    expect(INBOUND_PAYLOAD_SCHEMAS.get("constructor")).toBeUndefined();
    expect(INBOUND_PAYLOAD_SCHEMAS.get("__proto__")).toBeUndefined();
    expect(INBOUND_PAYLOAD_SCHEMAS.get("toString")).toBeUndefined();

    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);
    const badTypes = ["constructor", "__proto__", "toString"] as const;

    for (let i = 0; i < badTypes.length; i += 1) {
      const badType = badTypes[i]!;
      const badEventId = `018f3a2e-7c1b-7d6e-9a3f-4d2c1b0a9f0${i + 1}`;
      const okEventId = `018f3a2e-7c1b-7d6e-9a3f-4d2c1b0a9f1${i + 1}`;

      const badOutcome = await processor.processRawMessage(
        "lms.quizzes",
        envelope({
          event_id: badEventId,
          event_type: badType,
          payload: { attempt_id: `att-bad-${i}` },
        }),
        meta({ partition: 0, offset: String(100 + i * 2), key: badType }),
      );
      expect(badOutcome.status).toBe("rejected");

      const okOutcome = await processor.processRawMessage(
        "lms.quizzes",
        envelope({
          event_id: okEventId,
          event_type: "quiz.submitted",
          payload: {
            attempt_id: `att-ok-after-${i}`,
            quiz_id: "q_1",
            variant_id: "v_1",
            score: 8,
            max_score: 10,
            duration_ms: 5000,
            answers_changed: 0,
          },
        }),
        meta({ partition: 0, offset: String(101 + i * 2), key: `stu-ok-${i}` }),
      );
      expect(okOutcome.status).toBe("processed");
    }

    const rejected = await store.getRejectedEvents();
    expect(rejected).toHaveLength(3);
    expect(rejected.map((r) => r.key)).toEqual(["constructor", "__proto__", "toString"]);
    expect(await store.getQuizAttempts({ student_id: "stu-1" })).toHaveLength(3);
  });
});
