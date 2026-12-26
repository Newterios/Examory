import { loadConfig } from "./config.js";
import { KafkaAnalyticsConsumer } from "./consumer/kafkaConsumer.js";
import { EventProcessor } from "./consumer/processor.js";
import { createApp } from "./http/app.js";
import { MongoAnalyticsStore } from "./store/mongoStore.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const store = new MongoAnalyticsStore(config.mongoUrl, config.mongoDb);
  await store.connect();

  const processor = new EventProcessor(store);
  const consumer = config.kafkaEnabled
    ? new KafkaAnalyticsConsumer({
        brokers: config.kafkaBrokers,
        groupId: config.kafkaGroupId,
        topics: config.kafkaTopics,
        processor,
      })
    : null;

  if (consumer) {
    await consumer.start();
  }

  const app = createApp({
    store,
    isConsumerReady: () => (consumer ? consumer.isRunning() : true),
  });

  const server = app.listen(config.port, () => {
    console.info(
      JSON.stringify({
        level: "info",
        msg: "analytics service listening",
        port: config.port,
        kafka_enabled: config.kafkaEnabled,
        topics: config.kafkaTopics,
      }),
    );
  });

  const shutdown = async () => {
    server.close();
    if (consumer) {
      await consumer.stop();
    }
    await store.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

main().catch((err) => {
  console.error(JSON.stringify({ level: "error", msg: "analytics startup failed", error: String(err) }));
  process.exit(1);
});
