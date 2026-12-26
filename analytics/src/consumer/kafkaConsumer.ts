import { Kafka, type Consumer } from "kafkajs";
import type { EventProcessor } from "./processor.js";

export interface KafkaConsumerOptions {
  brokers: string[];
  groupId: string;
  topics: string[];
  processor: EventProcessor;
}

export class KafkaAnalyticsConsumer {
  private readonly consumer: Consumer;
  private readonly topics: string[];
  private readonly processor: EventProcessor;
  private running = false;

  constructor(options: KafkaConsumerOptions) {
    const kafka = new Kafka({
      clientId: "examory-analytics",
      brokers: options.brokers,
    });
    this.consumer = kafka.consumer({ groupId: options.groupId });
    this.topics = options.topics;
    this.processor = options.processor;
  }

  isRunning(): boolean {
    return this.running;
  }

  async start(): Promise<void> {
    await this.consumer.connect();
    await this.consumer.subscribe({ topics: this.topics, fromBeginning: false });
    this.running = true;

    await this.consumer.run({
      eachMessage: async ({ topic, message }) => {
        const raw = message.value?.toString("utf8") ?? "";
        await this.processor.processRawMessage(topic, raw);
      },
    });
  }

  async stop(): Promise<void> {
    this.running = false;
    await this.consumer.disconnect();
  }
}
