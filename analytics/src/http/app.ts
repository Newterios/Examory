import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Express, type Request, type Response } from "express";
import {
  computeGradePercentage,
  computeGroupQuizAverage,
  computeLearningRiskCandidates,
  computeVariantComparison,
  normalizeQuizScore,
  round2,
} from "../metrics/engine.js";
import {
  getStudentDashboardFixture,
  getTeacherDashboardFixture,
} from "../metrics/fixtures.js";
import type { AnalyticsStore, SummaryFilter } from "../store/types.js";

export interface AppDependencies {
  store: AnalyticsStore;
  isConsumerReady?: () => boolean;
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

  // Offline Chart.js bundle and static interactive dashboard prototypes (LMS-16).
  app.get("/prototypes/vendor/chart.umd.min.js", (_req, res) => {
    res.sendFile(chartJsDistFile);
  });
  app.use("/prototypes", express.static(prototypesDir));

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
      last_processed_at:
        topicStatuses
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

  app.get("/v1/analytics/dashboards/student/:studentId", async (req, res) => {
    const courseId =
      typeof req.query.course_id === "string" && req.query.course_id.trim()
        ? req.query.course_id.trim()
        : "c_se101";

    if (req.query.fixture === "1") {
      res.status(200).json(getStudentDashboardFixture(req.params.studentId, courseId));
      return;
    }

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
        deps.store.getMaterialCompletions({ student_id: studentId, course_id: filter.course_id }),
        deps.store.getGrades({ ...filter, student_id: studentId }),
        deps.store.getTopicStatuses(),
      ]);

    const coverageEnd =
      topicStatuses
        .map((t) => t.last_processed_at)
        .filter((v): v is string => Boolean(v))
        .sort()
        .at(-1) ?? null;

    const scoreTrend = attempts
      .filter((a) => a.status === "submitted")
      .sort((a, b) => Date.parse(a.submitted_at ?? "") - Date.parse(b.submitted_at ?? ""))
      .map((a) => ({
        label: a.quiz_id,
        occurred_at: a.submitted_at,
        percentage: normalizeQuizScore(a.score, a.max_score),
      }));

    res.status(200).json({
      student_id: studentId,
      course_id: filter.course_id ?? null,
      synthetic_fixture: false,
      freshness: {
        refreshed_at: new Date().toISOString(),
        data_coverage_end: coverageEnd,
        stale: coverageEnd === null,
        timezone: "Asia/Almaty",
      },
      progress: {
        completed_count: completions.length,
        eligible_count: null,
        percentage: null,
        status: "catalog_required",
      },
      score_trend: scoreTrend,
      grades: grades.map((g) => ({
        target_type: g.target_type,
        target_id: g.target_id,
        grade: g.grade,
        max_grade: g.max_grade,
        percentage: computeGradePercentage(g.grade, g.max_grade),
        occurred_at: g.occurred_at,
      })),
      late_submissions_count: submissions.filter((s) => s.is_late).length,
    });
  });

  app.get("/v1/analytics/dashboards/teacher/:groupId", async (req, res) => {
    const courseId =
      typeof req.query.course_id === "string" && req.query.course_id.trim()
        ? req.query.course_id.trim()
        : "c_se101";

    if (req.query.fixture === "1") {
      res.status(200).json(getTeacherDashboardFixture(req.params.groupId, courseId));
      return;
    }

    const filter = parseSummaryFilter(req);
    if ("error" in filter) {
      sendProblem(res, 400, "invalid_parameter", "Invalid query parameter", filter.error);
      return;
    }

    const groupId = req.params.groupId;
    const [attempts, submissions, topicStatuses] = await Promise.all([
      deps.store.getQuizAttempts({ ...filter, group_id: groupId }),
      deps.store.getSubmissions({ ...filter, group_id: groupId }),
      deps.store.getTopicStatuses(),
    ]);

    const distinctStudents = new Set([
      ...attempts.map((a) => a.student_id),
      ...submissions.map((s) => s.student_id),
    ]);
    const rosterRaw =
      typeof req.query.roster_size === "string"
        ? Number.parseInt(req.query.roster_size, 10)
        : NaN;
    const rosterSize =
      Number.isFinite(rosterRaw) && rosterRaw > 0 ? rosterRaw : distinctStudents.size;

    const groupAvg = computeGroupQuizAverage(attempts, rosterSize, filter);
    const bins = [
      { bucket: "0-39%", min: 0, max: 40, students: 0 },
      { bucket: "40-59%", min: 40, max: 60, students: 0 },
      { bucket: "60-79%", min: 60, max: 80, students: 0 },
      { bucket: "80-100%", min: 80, max: 101, students: 0 },
    ];
    for (const s of groupAvg.per_student_averages) {
      const bin = bins.find((b) => s.average_pct >= b.min && s.average_pct < b.max);
      if (bin) bin.students += 1;
    }

    const learningSupport = computeLearningRiskCandidates(
      courseId,
      groupAvg.per_student_averages.map((s) => ({
        student_id: s.student_id,
        quiz_average: s.average_pct,
        scored_quizzes: s.scored_quizzes,
        overdue_required: 0,
      })),
    );

    const coverageEnd =
      topicStatuses
        .map((t) => t.last_processed_at)
        .filter((v): v is string => Boolean(v))
        .sort()
        .at(-1) ?? null;

    res.status(200).json({
      group_id: groupId,
      course_id: filter.course_id ?? null,
      synthetic_fixture: false,
      freshness: {
        refreshed_at: new Date().toISOString(),
        data_coverage_end: coverageEnd,
        stale: coverageEnd === null,
        timezone: "Asia/Almaty",
      },
      group_performance: {
        average_pct: groupAvg.average_pct,
        scored_students: groupAvg.scored_students,
        roster_size: groupAvg.roster_size,
        excluded_invalid_count: groupAvg.excluded_invalid_count,
        late_submissions: submissions.filter((s) => s.is_late).length,
        distribution: bins.map(({ bucket, students }) => ({ bucket, students })),
      },
      learning_support: learningSupport,
    });
  });

  app.get("/v1/analytics/variants/:quizId/:variantId/comparison", async (req, res) => {
    const asOf =
      typeof req.query.as_of === "string" && req.query.as_of.trim()
        ? req.query.as_of.trim()
        : new Date().toISOString();
    if (Number.isNaN(Date.parse(asOf))) {
      sendProblem(res, 400, "invalid_parameter", "Invalid query parameter", "as_of must be ISO-8601.");
      return;
    }

    const passThresholdRaw =
      typeof req.query.pass_threshold === "string"
        ? Number.parseFloat(req.query.pass_threshold)
        : 0.6;
    if (!Number.isFinite(passThresholdRaw) || passThresholdRaw <= 0 || passThresholdRaw > 1) {
      sendProblem(
        res,
        400,
        "invalid_parameter",
        "Invalid query parameter",
        "pass_threshold must be in (0, 1].",
      );
      return;
    }

    const scoringVersionRaw =
      typeof req.query.scoring_version === "string"
        ? Number.parseInt(req.query.scoring_version, 10)
        : 1;
    if (!Number.isFinite(scoringVersionRaw) || scoringVersionRaw < 1) {
      sendProblem(
        res,
        400,
        "invalid_parameter",
        "Invalid query parameter",
        "scoring_version must be a positive integer.",
      );
      return;
    }

    const attempts = await deps.store.getQuizAttempts({});
    const comparison = computeVariantComparison(attempts, {
      quiz_id: req.params.quizId,
      variant_id: req.params.variantId,
      as_of: asOf,
      pass_threshold: round2(passThresholdRaw),
      scoring_version: scoringVersionRaw,
    });

    res.status(200).json(comparison);
  });

  app.use((_req, res) => {
    sendProblem(res, 404, "not_found", "Not Found");
  });

  return app;
}
