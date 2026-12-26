import { describe, expect, it } from "vitest";
import { EventProcessor } from "../consumer/processor.js";
import { MemoryAnalyticsStore } from "../store/memoryStore.js";

function envelope(
  overrides: Partial<{
    event_id: string;
    event_type: string;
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
    event_id: overrides.event_id ?? "evt-1",
    event_type: overrides.event_type ?? "quiz.submitted",
    version: 1,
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

describe("EventProcessor (LMS-15)", () => {
  it("deduplicates repeated event_id deliveries without double-counting", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    const raw = envelope({
      event_id: "evt-dup-1",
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

    const first = await processor.processRawMessage("lms.quizzes", raw);
    const second = await processor.processRawMessage("lms.quizzes", raw);

    expect(first.status).toBe("processed");
    expect(second.status).toBe("duplicate");

    const attempts = await store.getQuizAttempts({ student_id: "stu-1" });
    expect(attempts).toHaveLength(1);
    expect(attempts[0]?.score).toBe(8);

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
        event_id: "evt-sub",
        event_type: "quiz.submitted",
        occurred_at: "2026-12-20T10:15:00.000Z",
        payload: {
          attempt_id: "att-ooo",
          quiz_id: "q_1",
          variant_id: "v_1",
          score: 7,
          max_score: 10,
          duration_ms: 900_000,
        },
      }),
    );

    await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: "evt-start",
        event_type: "quiz.started",
        occurred_at: "2026-12-20T10:00:00.000Z",
        payload: {
          attempt_id: "att-ooo",
          quiz_id: "q_1",
          variant_id: "v_1",
          question_count: 10,
          time_limit_sec: 1800,
        },
      }),
    );

    const [attempt] = await store.getQuizAttempts({ student_id: "stu-1" });
    expect(attempt?.status).toBe("submitted");
    expect(attempt?.score).toBe(7);
    expect(attempt?.question_count).toBe(10);
  });

  it("treats submitted_at === deadline_at as on time and > as late", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    await processor.processRawMessage(
      "lms.submissions",
      envelope({
        event_id: "evt-ontime",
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
    );

    await processor.processRawMessage(
      "lms.submissions",
      envelope({
        event_id: "evt-late",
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
        event_id: "evt-m1",
        event_type: "material.viewed",
        producer: "courses",
        payload: {
          material_id: "mat_1",
          module_id: "mod_1",
          view_duration_ms: 40_000,
          completed: true,
        },
      }),
    );

    await processor.processRawMessage(
      "lms.courses",
      envelope({
        event_id: "evt-m2",
        event_type: "material.viewed",
        producer: "courses",
        payload: {
          material_id: "mat_1",
          module_id: "mod_1",
          view_duration_ms: 80_000,
          completed: true,
        },
      }),
    );

    await processor.processRawMessage(
      "lms.courses",
      envelope({
        event_id: "evt-m3",
        event_type: "material.viewed",
        producer: "courses",
        payload: {
          material_id: "mat_2",
          module_id: "mod_1",
          view_duration_ms: 5_000,
          completed: false,
        },
      }),
    );

    const completions = await store.getMaterialCompletions({
      student_id: "stu-1",
      course_id: "c_10",
    });
    expect(completions).toHaveLength(1);
    expect(completions[0]?.last_view_duration_ms).toBe(80_000);
  });

  it("dead-letters invalid JSON, bad envelopes, and bad payloads without throwing", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    const r1 = await processor.processRawMessage("lms.quizzes", "{not json");
    const r2 = await processor.processRawMessage("lms.quizzes", JSON.stringify({ foo: "bar" }));
    const r3 = await processor.processRawMessage(
      "lms.quizzes",
      envelope({
        event_id: "evt-bad-payload",
        event_type: "quiz.submitted",
        payload: { attempt_id: "att-bad" },
      }),
    );

    expect(r1.status).toBe("rejected");
    expect(r2.status).toBe("rejected");
    expect(r3.status).toBe("rejected");

    const rejected = await store.getRejectedEvents();
    expect(rejected).toHaveLength(3);
  });
});
