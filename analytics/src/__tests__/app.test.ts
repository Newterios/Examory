import request from "supertest";
import { describe, expect, it } from "vitest";
import { EventProcessor } from "../consumer/processor.js";
import { createApp } from "../http/app.js";
import { MemoryAnalyticsStore } from "../store/memoryStore.js";

describe("Analytics HTTP API (LMS-15)", () => {
  it("serves /healthz, /readyz, and /v1/analytics/status", async () => {
    const store = new MemoryAnalyticsStore();
    const app = createApp({ store, isConsumerReady: () => true });

    const health = await request(app).get("/healthz");
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: "ok" });

    const ready = await request(app).get("/readyz");
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe("ready");

    const degradedApp = createApp({ store, isConsumerReady: () => false });
    const degraded = await request(degradedApp).get("/readyz");
    expect(degraded.status).toBe(503);

    const status = await request(app).get("/v1/analytics/status");
    expect(status.status).toBe(200);
    expect(status.body.timezone).toBe("Asia/Almaty");
  });

  it("aggregates student and group summaries with [from, to) period bounds", async () => {
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);

    await processor.processRawMessage(
      "lms.quizzes",
      JSON.stringify({
        event_id: "evt-q1",
        event_type: "quiz.submitted",
        version: 1,
        occurred_at: "2026-12-10T10:00:00.000Z",
        producer: "quizzes",
        actor: { user_id: "stu-1", role: "student" },
        context: { course_id: "c_10", group_id: "g_1", session_id: null },
        payload: {
          attempt_id: "att-1",
          quiz_id: "quiz-1",
          variant_id: "var-1",
          score: 8,
          max_score: 10,
          duration_ms: 100_000,
        },
      }),
    );

    await processor.processRawMessage(
      "lms.submissions",
      JSON.stringify({
        event_id: "evt-s1",
        event_type: "submission.created",
        version: 1,
        occurred_at: "2026-12-15T12:00:00.000Z",
        producer: "assignments",
        actor: { user_id: "stu-1", role: "student" },
        context: { course_id: "c_10", group_id: "g_1", session_id: null },
        payload: {
          submission_id: "sub-1",
          assignment_id: "a_1",
          attempt: 1,
          kind: "file",
          submitted_at: "2026-12-15T12:00:00.000Z",
          deadline_at: "2026-12-15T10:00:00.000Z",
        },
      }),
    );

    const app = createApp({ store });

    const studentRes = await request(app).get(
      "/v1/analytics/students/stu-1/summary?course_id=c_10&from=2026-12-01T00:00:00Z&to=2026-12-20T00:00:00Z",
    );
    expect(studentRes.status).toBe(200);
    expect(studentRes.body.counts).toMatchObject({
      quiz_attempts_submitted: 1,
      submissions_total: 1,
      submissions_late: 1,
    });

    const excludedRes = await request(app).get(
      "/v1/analytics/students/stu-1/summary?from=2026-12-20T00:00:00Z",
    );
    expect(excludedRes.status).toBe(200);
    expect(excludedRes.body.counts.quiz_attempts_submitted).toBe(0);

    const groupRes = await request(app).get(
      "/v1/analytics/groups/g_1/summary?course_id=c_10",
    );
    expect(groupRes.status).toBe(200);
    expect(groupRes.body.counts).toMatchObject({
      active_students: 1,
      quiz_attempts_submitted: 1,
      submissions_late: 1,
    });
  });

  it("returns RFC 9457 400 on invalid query parameters and 404 on unknown routes", async () => {
    const app = createApp({ store: new MemoryAnalyticsStore() });

    const badDate = await request(app).get(
      "/v1/analytics/students/stu-1/summary?from=not-a-date",
    );
    expect(badDate.status).toBe(400);
    expect(badDate.headers["content-type"]).toContain("application/problem+json");
    expect(badDate.body.code).toBe("invalid_parameter");

    const badRange = await request(app).get(
      "/v1/analytics/groups/g_1/summary?from=2026-12-20T00:00:00Z&to=2026-12-10T00:00:00Z",
    );
    expect(badRange.status).toBe(400);

    const missing = await request(app).get("/v1/analytics/nope");
    expect(missing.status).toBe(404);
  });
});
