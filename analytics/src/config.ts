export interface AnalyticsConfig {
  httpHost: string;
  port: number;
  prototypesEnabled: boolean;
  mongoUrl: string;
  mongoDb: string;
  kafkaBrokers: string[];
  kafkaGroupId: string;
  kafkaTopics: string[];
  kafkaEnabled: boolean;
  logLevel: "debug" | "info" | "warn" | "error";
}

function parseIntEnv(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseListEnv(value: string | undefined, fallback: string[]): string[] {
  if (!value) return fallback;
  const items = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length > 0 ? items : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AnalyticsConfig {
  const level = env.LOG_LEVEL ?? "info";
  const logLevel: AnalyticsConfig["logLevel"] =
    level === "debug" || level === "warn" || level === "error" ? level : "info";

  return {
    httpHost: env.ANALYTICS_HTTP_HOST?.trim() || "127.0.0.1",
    port: parseIntEnv(env.PORT, 8090),
    prototypesEnabled: env.ANALYTICS_PROTOTYPES === "enabled",
    mongoUrl: env.MONGO_URL ?? "mongodb://localhost:27017",
    mongoDb: env.MONGO_DB ?? "examory_analytics",
    kafkaBrokers: parseListEnv(env.KAFKA_BROKERS, ["localhost:9092"]),
    kafkaGroupId: env.KAFKA_GROUP_ID ?? "examory-analytics",
    kafkaTopics: parseListEnv(env.KAFKA_TOPICS, [
      "lms.quizzes",
      "lms.submissions",
      "lms.grades",
      "lms.courses",
    ]),
    kafkaEnabled: (env.KAFKA_ENABLED ?? "true").toLowerCase() !== "false",
    logLevel,
  };
}
