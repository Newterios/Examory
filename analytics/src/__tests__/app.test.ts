import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../http/app.js";
import { MemoryAnalyticsStore } from "../store/memoryStore.js";

describe("Analytics HTTP API (T-024 Part 1)", () => {
  it("serves /healthz, /readyz, and /v1/analytics/status (counts only)", async () => {
    const store = new MemoryAnalyticsStore();
    await store.recordTopicStat("lms.quizzes", "processed", "2026-12-20T10:00:00.000Z");

    const app = createApp({ store, isConsumerReady: () => true });

    const health = await request(app).get("/healthz");
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: "ok" });

    const ready = await request(app).get("/readyz");
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe("ready");

    const degradedConsumerApp = createApp({ store, isConsumerReady: () => false });
    const degradedConsumer = await request(degradedConsumerApp).get("/readyz");
    expect(degradedConsumer.status).toBe(503);
    expect(degradedConsumer.body.dependencies.kafka_consumer).toBe("stopped");

    const degradedStore = new MemoryAnalyticsStore();
    degradedStore.ping = async () => false;
    const degradedDbApp = createApp({ store: degradedStore, isConsumerReady: () => true });
    const degradedDb = await request(degradedDbApp).get("/readyz");
    expect(degradedDb.status).toBe(503);
    expect(degradedDb.body.dependencies.store).toBe("unavailable");

    const status = await request(app).get("/v1/analytics/status");
    expect(status.status).toBe(200);
    expect(status.body).toEqual({
      topics: [
        {
          topic: "lms.quizzes",
          processed_count: 1,
          duplicate_count: 0,
          rejected_count: 0,
          last_processed_at: "2026-12-20T10:00:00.000Z",
        },
      ],
      timezone: "Asia/Almaty",
    });
  });

  it("returns 404 for removed student and group summary routes and unknown paths", async () => {
    const app = createApp({ store: new MemoryAnalyticsStore() });

    for (const path of [
      "/v1/analytics/students/stu-1/summary",
      "/v1/analytics/students/stu-1/summary?course_id=c_10",
      "/v1/analytics/groups/g_1/summary",
      "/v1/analytics/groups/g_1/summary?course_id=c_10",
      "/v1/analytics/nope",
    ]) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(404);
      expect(res.headers["content-type"]).toContain("application/problem+json");
      expect(res.body.code).toBe("not_found");
    }
  });

  it("returns RFC 9457 400 on malformed JSON bodies", async () => {
    const app = createApp({ store: new MemoryAnalyticsStore() });

    const res = await request(app)
      .post("/v1/analytics/status")
      .set("Content-Type", "application/json")
      .send("{not valid json");

    expect(res.status).toBe(400);
    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(res.body).toMatchObject({
      type: "urn:examory:problem:invalid_json",
      status: 400,
      code: "invalid_json",
    });
  });

  it("returns RFC 9457 500 on unexpected errors without leaking details", async () => {
    const store = new MemoryAnalyticsStore();
    store.getTopicStatuses = async () => {
      throw new Error("secret mongo uri leaked");
    };
    const app = createApp({ store });

    const res = await request(app).get("/v1/analytics/status");

    expect(res.status).toBe(500);
    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(res.body).toEqual({
      type: "urn:examory:problem:internal_error",
      title: "Internal Server Error",
      status: 500,
      code: "internal_error",
    });
  });
});
