import path from "node:path";
import { fileURLToPath } from "node:url";
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import type { AnalyticsStore } from "../store/types.js";

export interface AppDependencies {
  store: AnalyticsStore;
  isConsumerReady?: () => boolean;
  enablePrototypes?: boolean;
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const prototypesDir = path.resolve(currentDir, "../../prototypes");
const chartJsDistFile = path.resolve(
  currentDir,
  "../../node_modules/chart.js/dist/chart.umd.min.js",
);

function sendProblem(
  res: Response,
  status: number,
  code: string,
  title: string,
  detail?: string,
): void {
  res
    .status(status)
    .type("application/problem+json")
    .json({
      type: `urn:examory:problem:${code}`,
      title,
      status,
      code,
      ...(detail !== undefined ? { detail } : {}),
    });
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "256kb" }));

  const enablePrototypes =
    deps.enablePrototypes ?? process.env.ANALYTICS_PROTOTYPES === "enabled";

  if (enablePrototypes) {
    // Offline Chart.js bundle and static fixture prototypes (enabled explicitly only).
    app.get("/prototypes/vendor/chart.umd.min.js", (_req, res) => {
      res.sendFile(chartJsDistFile);
    });
    app.use("/prototypes", express.static(prototypesDir));
  }

  app.get("/healthz", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.get("/readyz", async (_req, res) => {
    const dbOk = await deps.store.ping();
    const consumerOk = deps.isConsumerReady ? deps.isConsumerReady() : true;
    const ready = dbOk && consumerOk;
    res.status(ready ? 200 : 503).json({
      status: ready ? "ready" : "degraded",
      dependencies: {
        store: dbOk ? "ok" : "unavailable",
        kafka_consumer: consumerOk ? "ok" : "stopped",
      },
    });
  });

  app.get("/v1/analytics/status", async (_req, res) => {
    const topics = await deps.store.getTopicStatuses();
    res.status(200).json({
      topics,
      timezone: "Asia/Almaty",
    });
  });

  app.use((_req, res) => {
    sendProblem(res, 404, "not_found", "Not Found");
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      return;
    }
    const status =
      typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status: unknown }).status)
        : 500;
    const type =
      typeof err === "object" && err !== null && "type" in err
        ? String((err as { type: unknown }).type)
        : "";
    if (err instanceof SyntaxError && status === 400 && type === "entity.parse.failed") {
      sendProblem(
        res,
        400,
        "invalid_json",
        "Invalid JSON",
        "Request body is not valid JSON.",
      );
      return;
    }
    if (status === 413 && type === "entity.too.large") {
      sendProblem(
        res,
        413,
        "payload_too_large",
        "Payload Too Large",
        "Request body exceeds the 256kb limit.",
      );
      return;
    }
    sendProblem(res, 500, "internal_error", "Internal Server Error");
  });

  return app;
}
