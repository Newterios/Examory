import { EventEmitter } from "node:events";
import type { Consumer, EachMessageHandler } from "kafkajs";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { KafkaAnalyticsConsumer } from "../consumer/kafkaConsumer.js";
import { EventProcessor } from "../consumer/processor.js";
import { createApp } from "../http/app.js";
import { MemoryAnalyticsStore } from "../store/memoryStore.js";

const EVENTS = {
  GROUP_JOIN: "consumer.group_join",
  CRASH: "consumer.crash",
  STOP: "consumer.stop",
  DISCONNECT: "consumer.disconnect",
} as const;

function createFakeConsumer() {
  const emitter = new EventEmitter();
  let capturedEachMessage: EachMessageHandler | null = null;
  const subscribe = vi.fn(async () => undefined);
  const connect = vi.fn(async () => undefined);
  const disconnect = vi.fn(async () => undefined);
  const run = vi.fn(async (config: { eachMessage: EachMessageHandler }) => {
    capturedEachMessage = config.eachMessage;
  });

  const consumer = {
    events: EVENTS,
    connect,
    subscribe,
    run,
    disconnect,
    on: (event: string, listener: (payload: unknown) => void) => {
      emitter.on(event, listener);
      return () => emitter.off(event, listener);
    },
  } as unknown as Consumer;

  return {
    consumer,
    emitter,
    connect,
    subscribe,
    run,
    disconnect,
    emitEachMessage: (topic: string, partition: number, offset: string, key: string | null, value: string) => {
      if (!capturedEachMessage) throw new Error("run() was not called");
      return capturedEachMessage({
        topic,
        partition,
        message: {
          key: key === null ? null : Buffer.from(key, "utf8"),
          value: Buffer.from(value, "utf8"),
          timestamp: "0",
          attributes: 0,
          offset,
          size: value.length,
        },
        heartbeat: async () => undefined,
        pause: () => () => undefined,
      });
    },
  };
}

describe("KafkaAnalyticsConsumer readiness and replay (T-024 Part 1)", () => {
  it("subscribes with fromBeginning: true and tracks readiness via GROUP_JOIN/CRASH/STOP/DISCONNECT", async () => {
    const fake = createFakeConsumer();
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);
    const onFatalCrash = vi.fn();

    const kafkaConsumer = new KafkaAnalyticsConsumer({
      brokers: ["localhost:9092"],
      groupId: "examory-analytics",
      topics: ["lms.quizzes", "lms.courses"],
      processor,
      consumer: fake.consumer,
      onFatalCrash,
    });

    const app = createApp({ store, isConsumerReady: () => kafkaConsumer.isReady() });

    // Before start / GROUP_JOIN: /readyz is 503.
    expect(kafkaConsumer.isReady()).toBe(false);
    expect((await request(app).get("/readyz")).status).toBe(503);

    await kafkaConsumer.start();
    expect(fake.subscribe).toHaveBeenCalledWith({
      topics: ["lms.quizzes", "lms.courses"],
      fromBeginning: true,
    });
    // Still 503 until GROUP_JOIN fires.
    expect(kafkaConsumer.isReady()).toBe(false);
    expect((await request(app).get("/readyz")).status).toBe(503);

    // After GROUP_JOIN: /readyz is 200.
    fake.emitter.emit(EVENTS.GROUP_JOIN, { payload: {} });
    expect(kafkaConsumer.isReady()).toBe(true);
    expect((await request(app).get("/readyz")).status).toBe(200);

    // Restartable CRASH clears ready without calling fatal exit handler.
    fake.emitter.emit(EVENTS.CRASH, {
      payload: { restart: true, groupId: "examory-analytics", error: new Error("transient") },
    });
    expect(kafkaConsumer.isReady()).toBe(false);
    expect((await request(app).get("/readyz")).status).toBe(503);
    expect(onFatalCrash).not.toHaveBeenCalled();

    // STOP clears ready.
    fake.emitter.emit(EVENTS.GROUP_JOIN, { payload: {} });
    expect(kafkaConsumer.isReady()).toBe(true);
    fake.emitter.emit(EVENTS.STOP, { payload: null });
    expect(kafkaConsumer.isReady()).toBe(false);
    expect((await request(app).get("/readyz")).status).toBe(503);

    // DISCONNECT clears ready.
    fake.emitter.emit(EVENTS.GROUP_JOIN, { payload: {} });
    expect(kafkaConsumer.isReady()).toBe(true);
    fake.emitter.emit(EVENTS.DISCONNECT, { payload: null });
    expect(kafkaConsumer.isReady()).toBe(false);
    expect((await request(app).get("/readyz")).status).toBe(503);

    // Non-restartable CRASH clears ready, logs, and triggers fatal crash callback.
    fake.emitter.emit(EVENTS.GROUP_JOIN, { payload: {} });
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fatalError = new Error("fatal broker error");
    fake.emitter.emit(EVENTS.CRASH, {
      payload: { restart: false, groupId: "examory-analytics", error: fatalError },
    });
    expect(kafkaConsumer.isReady()).toBe(false);
    expect((await request(app).get("/readyz")).status).toBe(503);
    expect(consoleSpy).toHaveBeenCalledOnce();
    expect(onFatalCrash).toHaveBeenCalledWith(fatalError);
    consoleSpy.mockRestore();

    await kafkaConsumer.stop();
    expect(fake.disconnect).toHaveBeenCalledOnce();
  });

  it("forwards partition, offset, key, and raw message value to EventProcessor", async () => {
    const fake = createFakeConsumer();
    const store = new MemoryAnalyticsStore();
    const processor = new EventProcessor(store);
    const kafkaConsumer = new KafkaAnalyticsConsumer({
      brokers: ["localhost:9092"],
      groupId: "examory-analytics",
      topics: ["lms.quizzes"],
      processor,
      consumer: fake.consumer,
    });

    await kafkaConsumer.start();
    const raw = "{broken-json";
    await fake.emitEachMessage("lms.quizzes", 3, "77", "stu-9", raw);

    const [rejected] = await store.getRejectedEvents();
    expect(rejected).toMatchObject({
      topic: "lms.quizzes",
      partition: 3,
      offset: "77",
      key: "stu-9",
      event_id: null,
      reason: "invalid_json",
      raw_value: raw,
    });
  });
});
