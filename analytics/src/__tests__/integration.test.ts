import { randomBytes } from "node:crypto";
import { Kafka, logLevel, type Admin, type Producer } from "kafkajs";
import { MongoClient } from "mongodb";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { KafkaAnalyticsConsumer } from "../consumer/kafkaConsumer.js";
import { EventProcessor } from "../consumer/processor.js";
import { createApp } from "../http/app.js";
import { MongoAnalyticsStore } from "../store/mongoStore.js";

const ENABLED = process.env.ANALYTICS_INTEGRATION === "1";
const MONGO_URL = process.env.MONGO_URL ?? "mongodb://127.0.0.1:27018";
const KAFKA_BROKERS = (process.env.KAFKA_BROKERS ?? "127.0.0.1:19092")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const QUIZZES_TOPIC = "lms.quizzes";
const GRADES_TOPIC = "lms.grades";
const COURSES_TOPIC = "lms.courses";
const HISTORICAL_COUNT = 50;

function makeUuidV7(index: number): string {
  const ts = BigInt(Date.now() + index);
  const hexTs = ts.toString(16).padStart(12, "0");
  const seqHex = (index & 0xfff).toString(16).padStart(3, "0");
  const randHex = randomBytes(8).toString("hex");
  const variantNibble = (["8", "9", "a", "b"] as const)[index % 4]!;
  return `${hexTs.slice(0, 8)}-${hexTs.slice(8, 12)}-7${seqHex}-${variantNibble}${randHex.slice(0, 3)}-${randHex.slice(3, 15)}`;
}

function makeEnvelope(params: {
  eventId: string;
  eventType: string;
  producer: string;
  userId: string;
  role: "student" | "teacher" | "admin" | "system";
  courseId?: string | null;
  groupId?: string | null;
  occurredAt?: string;
  payload: Record<string, unknown>;
}): string {
  return JSON.stringify({
    event_id: params.eventId,
    event_type: params.eventType,
    version: 1,
    occurred_at: params.occurredAt ?? new Date().toISOString(),
    producer: params.producer,
    actor: {
      user_id: params.userId,
      role: params.role,
    },
    context: {
      course_id: params.courseId === undefined ? "c_it_1" : params.courseId,
      group_id: params.groupId === undefined ? "g_it_1" : params.groupId,
      session_id: null,
    },
    payload: params.payload,
  });
}

async function waitFor(
  label: string,
  predicate: () => Promise<boolean>,
  timeoutMs = 30_000,
  intervalMs = 200,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for: ${label}`);
}

describe.skipIf(!ENABLED)("Analytics live Kafka + MongoDB integration (T-024 Part 1)", () => {
  const runId = `${Date.now()}-${randomBytes(3).toString("hex")}`;
  const dbName = `examory_analytics_it_${runId.replace(/-/g, "_")}`;
  const groupId = `examory-analytics-it-${runId}`;
  const topics = [QUIZZES_TOPIC, "lms.submissions", GRADES_TOPIC, "lms.courses"];

  let kafka: Kafka;
  let admin: Admin;
  let producer: Producer;
  let mongoClient: MongoClient;
  let store: MongoAnalyticsStore;
  let consumer: KafkaAnalyticsConsumer | null = null;

  beforeAll(async () => {
    kafka = new Kafka({
      clientId: `examory-analytics-it-${runId}`,
      brokers: KAFKA_BROKERS,
      logLevel: logLevel.ERROR,
    });
    admin = kafka.admin();
    producer = kafka.producer();
    await admin.connect();
    await admin.createTopics({
      waitForLeaders: true,
      topics: topics.map((topic) => ({ topic, numPartitions: 1, replicationFactor: 1 })),
    });
    await producer.connect();

    mongoClient = new MongoClient(MONGO_URL);
    await mongoClient.connect();
    store = new MongoAnalyticsStore(MONGO_URL, dbName);
    await store.connect();
  }, 60_000);

  afterAll(async () => {
    if (consumer) {
      await consumer.stop().catch(() => undefined);
      consumer = null;
    }
    await producer?.disconnect().catch(() => undefined);
    await admin?.disconnect().catch(() => undefined);
    if (mongoClient) {
      await mongoClient.db(dbName).dropDatabase().catch(() => undefined);
      await mongoClient.close().catch(() => undefined);
    }
    await store?.close().catch(() => undefined);
  }, 30_000);

  it(
    "replays 50 historical events fromBeginning, enforces MongoDB uniqueness/NFR-9, and tracks /readyz lifecycle",
    async () => {
      const db = mongoClient.db(dbName);
      const baseTimeMs = Date.parse("2026-12-20T10:00:00.000Z");

      // 1. Produce 50 distinct valid UUIDv7 quiz.submitted events BEFORE creating/starting the consumer.
      const historicalEvents = Array.from({ length: HISTORICAL_COUNT }, (_, idx) => {
        const eventId = makeUuidV7(idx + 1);
        const attemptId = `att-it-${runId}-${idx}`;
        const raw = makeEnvelope({
          eventId,
          eventType: "quiz.submitted",
          producer: "quizzes",
          userId: `stu-it-${idx % 5}`,
          role: "student",
          occurredAt: new Date(baseTimeMs + idx * 1000).toISOString(),
          payload: {
            attempt_id: attemptId,
            quiz_id: "q_it_1",
            variant_id: "v_it_1",
            score: idx % 11,
            max_score: 10,
            duration_ms: 60_000 + idx * 500,
            answers_changed: idx % 3,
          },
        });
        return { eventId, attemptId, raw, key: `stu-it-${idx % 5}` };
      });

      await producer.send({
        topic: QUIZZES_TOPIC,
        messages: historicalEvents.map((ev) => ({ key: ev.key, value: ev.raw })),
      });

      // Confirm Kafka holds all 50 messages before any consumer joins this group.
      const offsetsBefore = await admin.fetchTopicOffsets(QUIZZES_TOPIC);
      const totalAvailable = offsetsBefore.reduce((sum, p) => sum + Number(p.high) - Number(p.low), 0);
      expect(totalAvailable).toBeGreaterThanOrEqual(HISTORICAL_COUNT);

      // 2. Construct consumer + Express app and verify /readyz is 503 BEFORE start / GROUP_JOIN.
      const processor = new EventProcessor(store);
      const fatalErrors: Error[] = [];
      consumer = new KafkaAnalyticsConsumer({
        brokers: KAFKA_BROKERS,
        groupId,
        topics,
        processor,
        onFatalCrash: (err) => {
          fatalErrors.push(err);
        },
      });
      const app = createApp({ store, isConsumerReady: () => consumer?.isReady() ?? false });

      const readyBefore = await request(app).get("/readyz");
      expect(readyBefore.status).toBe(503);
      expect(readyBefore.body).toEqual({
        status: "degraded",
        dependencies: {
          store: "ok",
          kafka_consumer: "stopped",
        },
      });

      // Start consumer and verify /readyz transitions to 200 after GROUP_JOIN.
      await consumer.start();
      await waitFor("Kafka GROUP_JOIN readiness", async () => consumer?.isReady() === true);

      const readyJoined = await request(app).get("/readyz");
      expect(readyJoined.status).toBe(200);
      expect(readyJoined.body).toEqual({
        status: "ready",
        dependencies: {
          store: "ok",
          kafka_consumer: "ok",
        },
      });

      // Verify all 50 historical events are processed and persisted in real MongoDB.
      const attemptIds = historicalEvents.map((e) => e.attemptId);
      await waitFor("50 historical quiz_attempts persisted", async () => {
        const count = await db
          .collection("quiz_attempts")
          .countDocuments({ attempt_id: { $in: attemptIds } });
        return count === HISTORICAL_COUNT;
      });

      await waitFor("topic_statuses.processed_count >= 50", async () => {
        const statusDoc = await db
          .collection("topic_statuses")
          .findOne<{ processed_count?: number }>({ topic: QUIZZES_TOPIC });
        return (statusDoc?.processed_count ?? 0) >= HISTORICAL_COUNT;
      });

      const statusResBeforeDup = await request(app).get("/v1/analytics/status");
      expect(statusResBeforeDup.status).toBe(200);
      const quizTopicStatus = (
        statusResBeforeDup.body.topics as Array<{
          topic: string;
          processed_count: number;
          duplicate_count?: number;
          rejected_count?: number;
          last_processed_at: string | null;
        }>
      ).find((t) => t.topic === QUIZZES_TOPIC);
      expect(quizTopicStatus).toBeDefined();
      expect(quizTopicStatus!.processed_count).toBeGreaterThanOrEqual(HISTORICAL_COUNT);
      expect(quizTopicStatus!.last_processed_at).not.toBeNull();
      const processedBeforeDup = quizTopicStatus!.processed_count;

      // 3. Redeliver a duplicate event_id and assert it does not double-count.
      const duplicateSource = historicalEvents[0]!;
      await producer.send({
        topic: QUIZZES_TOPIC,
        messages: [{ key: duplicateSource.key, value: duplicateSource.raw }],
      });

      await waitFor("duplicate_count >= 1 on lms.quizzes", async () => {
        const doc = await db
          .collection("topic_statuses")
          .findOne<{ duplicate_count?: number }>({ topic: QUIZZES_TOPIC });
        return (doc?.duplicate_count ?? 0) >= 1;
      });

      expect(
        await db.collection("quiz_attempts").countDocuments({ attempt_id: { $in: attemptIds } }),
      ).toBe(HISTORICAL_COUNT);
      expect(
        await db.collection("processed_events").countDocuments({ event_id: duplicateSource.eventId }),
      ).toBe(1);
      const statusAfterDup = await db
        .collection("topic_statuses")
        .findOne<{ processed_count: number; duplicate_count: number }>({ topic: QUIZZES_TOPIC });
      expect(statusAfterDup?.processed_count).toBe(processedBeforeDup);
      expect(statusAfterDup?.duplicate_count).toBeGreaterThanOrEqual(1);

      // 4. Produce a malformed event (> 500 chars) and verify rejected_events + unique index.
      const malformedKey = `bad-key-${runId}`;
      const malformedRaw = `{malformed-json ${"z".repeat(650)}`;
      expect(malformedRaw.length).toBeGreaterThan(500);

      const [badMeta] = await producer.send({
        topic: QUIZZES_TOPIC,
        messages: [{ key: malformedKey, value: malformedRaw }],
      });
      expect(badMeta).toBeDefined();
      const badPartition = badMeta!.partition;
      const badOffset = String(badMeta!.baseOffset);

      await waitFor("malformed event persisted in rejected_events", async () => {
        const doc = await db.collection("rejected_events").findOne({
          topic: QUIZZES_TOPIC,
          partition: badPartition,
          offset: badOffset,
        });
        return doc !== null;
      });

      const rejectedDoc = await db.collection("rejected_events").findOne({
        topic: QUIZZES_TOPIC,
        partition: badPartition,
        offset: badOffset,
      });
      expect(rejectedDoc).toMatchObject({
        topic: QUIZZES_TOPIC,
        partition: badPartition,
        offset: badOffset,
        key: malformedKey,
        event_id: null,
        reason: "invalid_json",
        raw_value: malformedRaw,
      });
      expect((rejectedDoc!.raw_value as string).length).toBeGreaterThan(500);

      const rejectedCountBeforeRepeat = await db
        .collection("topic_statuses")
        .findOne<{ rejected_count?: number }>({ topic: QUIZZES_TOPIC });

      // Store wrapper deduplicates repeats cleanly using the unique index (topic, partition, offset).
      const duplicateRejectedInserted = await store.recordRejectedEvent({
        topic: QUIZZES_TOPIC,
        partition: badPartition,
        offset: badOffset,
        key: malformedKey,
        event_id: null,
        reason: "invalid_json",
        raw_value: malformedRaw,
        rejected_at: new Date().toISOString(),
      });
      expect(duplicateRejectedInserted).toBe(false);

      // Direct MongoDB insert proves the unique index (topic, partition, offset) is actually enforced.
      await expect(
        db.collection("rejected_events").insertOne({
          topic: QUIZZES_TOPIC,
          partition: badPartition,
          offset: badOffset,
          key: malformedKey,
          event_id: null,
          reason: "invalid_json",
          raw_value: malformedRaw,
          rejected_at: new Date().toISOString(),
        }),
      ).rejects.toMatchObject({ code: 11000 });

      const rejectedCountAfterRepeat = await db
        .collection("topic_statuses")
        .findOne<{ rejected_count?: number }>({ topic: QUIZZES_TOPIC });
      expect(rejectedCountAfterRepeat?.rejected_count).toBe(
        rejectedCountBeforeRepeat?.rejected_count,
      );

      // 5. Verify NFR-9: quiz.answered is NOT stored in quiz_answers; risk.reviewed omits comment.
      const answerEventId = makeUuidV7(1001);
      const reviewEventId = makeUuidV7(1002);
      const riskId = `risk-it-${runId}`;
      const secretComment = `confidential-note-${runId}`;

      await producer.send({
        topic: QUIZZES_TOPIC,
        messages: [
          {
            key: "stu-it-nfr9",
            value: makeEnvelope({
              eventId: answerEventId,
              eventType: "quiz.answered",
              producer: "quizzes",
              userId: "stu-it-nfr9",
              role: "student",
              payload: {
                attempt_id: `att-it-nfr9-${runId}`,
                question_id: "qst_1",
                question_index: 0,
                answer_hash: "a".repeat(64),
                is_change: false,
                time_since_shown_ms: 1200,
                time_since_attempt_start_ms: 5000,
              },
            }),
          },
        ],
      });

      await producer.send({
        topic: GRADES_TOPIC,
        messages: [
          {
            key: riskId,
            value: makeEnvelope({
              eventId: reviewEventId,
              eventType: "risk.reviewed",
              producer: "grading",
              userId: "teacher-it-1",
              role: "teacher",
              payload: {
                risk_id: riskId,
                target_type: "submission",
                target_id: `sub-it-${runId}`,
                decision: "dismissed",
                reviewed_by: "teacher-it-1",
                comment: secretComment,
              },
            }),
          },
        ],
      });

      await waitFor("NFR-9 quiz.answered and risk.reviewed processed", async () => {
        const count = await db.collection("processed_events").countDocuments({
          event_id: { $in: [answerEventId, reviewEventId] },
        });
        return count === 2;
      });

      const collections = await db.listCollections({ name: "quiz_answers" }).toArray();
      expect(collections).toHaveLength(0);

      const reviewDoc = await db
        .collection("risk_reviews")
        .findOne<Record<string, unknown>>({ risk_id: riskId });
      expect(reviewDoc).not.toBeNull();
      expect(reviewDoc).toMatchObject({
        risk_id: riskId,
        target_type: "submission",
        target_id: `sub-it-${runId}`,
        decision: "dismissed",
        reviewed_by: "teacher-it-1",
      });
      expect(Object.hasOwn(reviewDoc!, "comment")).toBe(false);
      expect(JSON.stringify(reviewDoc)).not.toContain(secretComment);

      // 5b. Verify topic_statuses initializes missing counters to 0 and last_processed_at to null.
      await waitFor("topic_statuses updated for lms.grades", async () => {
        const doc = await db
          .collection("topic_statuses")
          .findOne<{ processed_count?: number }>({ topic: GRADES_TOPIC });
        return (doc?.processed_count ?? 0) >= 1;
      });
      const statusAfterNfr9 = await request(app).get("/v1/analytics/status");
      expect(statusAfterNfr9.status).toBe(200);
      const gradesStatus = (statusAfterNfr9.body.topics as Array<Record<string, unknown>>).find(
        (t) => t.topic === GRADES_TOPIC,
      );
      expect(gradesStatus).toBeDefined();
      expect(gradesStatus!.processed_count as number).toBeGreaterThanOrEqual(1);
      expect(gradesStatus!.duplicate_count).toBe(0);
      expect(gradesStatus!.rejected_count).toBe(0);
      expect(typeof gradesStatus!.last_processed_at).toBe("string");

      const coursesTopicBefore = await db
        .collection("topic_statuses")
        .findOne<{ processed_count?: number; rejected_count?: number }>({ topic: COURSES_TOPIC });
      const hadCoursesProcessed = (coursesTopicBefore?.processed_count ?? 0) > 0;
      const coursesRejBefore = coursesTopicBefore?.rejected_count ?? 0;

      const coursesMalformed = `{courses-bad ${"x".repeat(600)}`;
      const [coursesBadMeta] = await producer.send({
        topic: COURSES_TOPIC,
        messages: [{ key: `bad-course-${runId}`, value: coursesMalformed }],
      });
      expect(coursesBadMeta).toBeDefined();

      await waitFor("rejected event recorded on lms.courses", async () => {
        const doc = await db
          .collection("topic_statuses")
          .findOne<{ rejected_count?: number }>({ topic: COURSES_TOPIC });
        return (doc?.rejected_count ?? 0) >= coursesRejBefore + 1;
      });

      const statusCoursesRejectedOnly = await request(app).get("/v1/analytics/status");
      const coursesStatusRej = (
        statusCoursesRejectedOnly.body.topics as Array<Record<string, unknown>>
      ).find((t) => t.topic === COURSES_TOPIC);
      expect(coursesStatusRej).toBeDefined();
      expect(coursesStatusRej!.rejected_count as number).toBeGreaterThanOrEqual(coursesRejBefore + 1);
      expect(coursesStatusRej!.duplicate_count).toBe(0);
      if (!hadCoursesProcessed) {
        expect(coursesStatusRej!.processed_count).toBe(0);
        expect(coursesStatusRej!.last_processed_at).toBeNull();
      }

      const courseEventId = makeUuidV7(1003);
      const coursesProcBefore = (coursesStatusRej!.processed_count as number) ?? 0;
      await producer.send({
        topic: COURSES_TOPIC,
        messages: [
          {
            key: "stu-it-course",
            value: makeEnvelope({
              eventId: courseEventId,
              eventType: "material.viewed",
              producer: "courses",
              userId: "stu-it-course",
              role: "student",
              payload: {
                material_id: `mat-it-${runId}`,
                module_id: "mod_1",
                view_duration_ms: 5000,
                completed: false,
              },
            }),
          },
        ],
      });

      await waitFor("material.viewed stat updated on lms.courses", async () => {
        const doc = await db
          .collection("topic_statuses")
          .findOne<{ processed_count?: number }>({ topic: COURSES_TOPIC });
        return (doc?.processed_count ?? 0) >= coursesProcBefore + 1;
      });

      const statusCoursesAfterProcessed = await request(app).get("/v1/analytics/status");
      const coursesStatusBoth = (
        statusCoursesAfterProcessed.body.topics as Array<Record<string, unknown>>
      ).find((t) => t.topic === COURSES_TOPIC);
      expect(coursesStatusBoth).toBeDefined();
      expect(coursesStatusBoth!.processed_count as number).toBeGreaterThanOrEqual(coursesProcBefore + 1);
      expect(coursesStatusBoth!.duplicate_count).toBe(0);
      expect(coursesStatusBoth!.rejected_count as number).toBeGreaterThanOrEqual(coursesRejBefore + 1);
      expect(typeof coursesStatusBoth!.last_processed_at).toBe("string");

      // 6. Stop consumer and verify /readyz returns 503 after disconnect.
      await consumer.stop();
      consumer = null;
      const readyAfterStop = await request(app).get("/readyz");
      expect(readyAfterStop.status).toBe(503);
      expect(readyAfterStop.body).toEqual({
        status: "degraded",
        dependencies: {
          store: "ok",
          kafka_consumer: "stopped",
        },
      });

      expect(fatalErrors).toHaveLength(0);
    },
    90_000,
  );
});
