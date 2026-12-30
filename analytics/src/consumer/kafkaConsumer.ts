import { Kafka, type Consumer } from "kafkajs";
import type { EventProcessor } from "./processor.js";

export interface KafkaConsumerOptions {
  brokers: string[];
  groupId: string;
  topics: string[];
  processor: EventProcessor;
  consumer?: Consumer;
  onFatalCrash?: (error: Error) => void;
}

export class KafkaAnalyticsConsumer {
  private readonly consumer: Consumer;
  private readonly topics: string[];
  private readonly processor: EventProcessor;
  private readonly onFatalCrash: (error: Error) => void;
  private ready = false;

  constructor(options: KafkaConsumerOptions) {
    if (options.consumer) {
      this.consumer = options.consumer;
    } else {
      const kafka = new Kafka({
        clientId: "examory-analytics",
        brokers: options.brokers,
      });
      this.consumer = kafka.consumer({ groupId: options.groupId });
    }
    this.topics = options.topics;
    this.processor = options.processor;
    this.onFatalCrash = options.onFatalCrash ?? (() => process.exit(1));

    this.consumer.on(this.consumer.events.GROUP_JOIN, () => {
      this.ready = true;
    });

    this.consumer.on(this.consumer.events.CRASH, (event) => {
      this.ready = false;
      if (!event.payload.restart) {
        console.error(
          JSON.stringify({
            level: "error",
            msg: "kafka consumer crashed without restart",
            group_id: event.payload.groupId,
            error: String(event.payload.error),
          }),
        );
        this.onFatalCrash(event.payload.error);
      }
    });

    this.consumer.on(this.consumer.events.STOP, () => {
      this.ready = false;
    });

    this.consumer.on(this.consumer.events.DISCONNECT, () => {
      this.ready = false;
    });
  }

  isReady(): boolean {
    return this.ready;
  }

  async start(): Promise<void> {
    await this.consumer.connect();
    await this.consumer.subscribe({ topics: this.topics, fromBeginning: true });

    await this.consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        const raw = message.value?.toString("utf8") ?? "";
        await this.processor.processRawMessage(topic, raw, {
          partition,
          offset: message.offset,
          key: message.key?.toString("utf8") ?? null,
        });
      },
    });
  }

  async stop(): Promise<void> {
    this.ready = false;
    await this.consumer.disconnect();
  }
}
