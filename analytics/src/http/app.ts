import express, { type Express, type Request, type Response } from "express";
import type { AnalyticsStore, SummaryFilter } from "../store/types.js";

export interface AppDependencies {
  store: AnalyticsStore;
  isConsumerReady?: () => boolean;
}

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
      detail,
    });
}

function parseSummaryFilter(req: Request): SummaryFilter | { error: string } {
  const courseId =
    typeof req.query.course_id === "string" && req.query.course_id.trim()
      ? req.query.course_id.trim()
      : undefined;
  const from =
    typeof req.query.from === "string" && req.query.from.trim()
      ? req.query.from.trim()
      : undefined;
  const to =
    typeof req.query.to === "string" && req.query.to.trim()
      ? req.query.to.trim()
      : undefined;

  if (from && Number.isNaN(Date.parse(from))) {
    return { error: "Query parameter 'from' must be a valid ISO-8601 timestamp." };
  }
  if (to && Number.isNaN(Date.parse(to))) {
    return { error: "Query parameter 'to' must be a valid ISO-8601 timestamp." };
  }
  if (from && to && Date.parse(from) >= Date.parse(to)) {
    return { error: "'from' must be earlier than 'to' (start-inclusive, end-exclusive)." };
  }

  return { course_id: courseId, from, to };
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "256kb" }));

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

  app.get("/v1/analytics/students/:studentId/summary", async (req, res) => {
    const filter = parseSummaryFilter(req);
    if ("error" in filter) {
      sendProblem(res, 400, "invalid_parameter", "Invalid query parameter", filter.error);
      return;
    }

    const studentId = req.params.studentId;
    const [attempts, submissions, completions, grades, topicStatuses] =
      await Promise.all([
        deps.store.getQuizAttempts({ ...filter, student_id: studentId }),
        deps.store.getSubmissions({ ...filter, student_id: studentId }),
        deps.store.getMaterialCompletions({
          student_id: studentId,
          course_id: filter.course_id,
        }),
        deps.store.getGrades({ ...filter, student_id: studentId }),
        deps.store.getTopicStatuses(),
      ]);

    const submittedAttempts = attempts.filter((a) => a.status === "submitted");
    const lateSubmissions = submissions.filter((s) => s.is_late);

    res.status(200).json({
      student_id: studentId,
      course_id: filter.course_id ?? null,
      period: { from: filter.from ?? null, to: filter.to ?? null },
      timezone: "Asia/Almaty",
      counts: {
        quiz_attempts_started: attempts.length,
        quiz_attempts_submitted: submittedAttempts.length,
        submissions_total: submissions.length,
        submissions_late: lateSubmissions.length,
        materials_completed: completions.length,
        grades_assigned: grades.length,
      },
      quiz_attempts: submittedAttempts,
      submissions,
      completed_materials: completions,
      grades,
      last_processed_at: topicStatuses
        .map((t) => t.last_processed_at)
        .filter((v): v is string => Boolean(v))
        .sort()
        .at(-1) ?? null,
    });
  });

  app.get("/v1/analytics/groups/:groupId/summary", async (req, res) => {
    const filter = parseSummaryFilter(req);
    if ("error" in filter) {
      sendProblem(res, 400, "invalid_parameter", "Invalid query parameter", filter.error);
      return;
    }

    const groupId = req.params.groupId;
    const [attempts, submissions, grades] = await Promise.all([
      deps.store.getQuizAttempts({ ...filter, group_id: groupId }),
      deps.store.getSubmissions({ ...filter, group_id: groupId }),
      deps.store.getGrades({ ...filter, group_id: groupId }),
    ]);

    const submittedAttempts = attempts.filter((a) => a.status === "submitted");
    const distinctStudents = new Set([
      ...attempts.map((a) => a.student_id),
      ...submissions.map((s) => s.student_id),
    ]);

    res.status(200).json({
      group_id: groupId,
      course_id: filter.course_id ?? null,
      period: { from: filter.from ?? null, to: filter.to ?? null },
      timezone: "Asia/Almaty",
      counts: {
        active_students: distinctStudents.size,
        quiz_attempts_submitted: submittedAttempts.length,
        submissions_total: submissions.length,
        submissions_late: submissions.filter((s) => s.is_late).length,
        grades_assigned: grades.length,
      },
    });
  });

  app.use((_req, res) => {
    sendProblem(res, 404, "not_found", "Not Found");
  });

  return app;
}
