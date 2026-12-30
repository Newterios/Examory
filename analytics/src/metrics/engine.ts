import { createHash } from "node:crypto";
import type {
  AnalyticsEventPayload,
  GroupRiskItem,
  VariantLeakRiskPayload,
} from "../contracts/events.js";
import type { QuizAttemptRecord, SummaryFilter } from "../store/types.js";

// Matches RISK_NAMESPACE in ml/service/scoring.py (origin/LMS-38-m4-quiz-core).
export const RISK_NAMESPACE = "6f1c2d3e-4b5a-5c6d-8e7f-90a1b2c3d4e5";
export const VARIANT_LEAK_MODEL_NAME = "variant-rate-delta-v1";
export const VARIANT_LEAK_MODEL_VERSION = "1.0.0";

function uuidToBytes(uuid: string): Buffer {
  const hex = uuid.replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) {
    throw new RangeError(`Invalid UUID namespace: ${uuid}`);
  }
  return Buffer.from(hex, "hex");
}

function uuidV5(namespaceUuid: string, name: string): string {
  const nsBytes = uuidToBytes(namespaceUuid);
  const hash = createHash("sha1")
    .update(nsBytes)
    .update(name, "utf8")
    .digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function deterministicVariantLeakRiskId(
  quizId: string,
  variantId: string,
  scoringVersion: number,
  windowStart: string,
  modelVersion: string = VARIANT_LEAK_MODEL_VERSION,
): string {
  return uuidV5(
    RISK_NAMESPACE,
    `risk.variant_leak:${quizId}:${variantId}:${scoringVersion}:${windowStart}:${modelVersion}`,
  );
}

export interface MaterialProgressResult {
  completed_count: number;
  eligible_count: number;
  percentage: number | null;
  status: "ok" | "not_applicable";
}

export function materialProgress(
  completedMaterialIds: string[],
  eligibleMaterialIds: string[],
): MaterialProgressResult {
  const eligible = new Set(eligibleMaterialIds);
  if (eligible.size === 0) {
    return {
      completed_count: 0,
      eligible_count: 0,
      percentage: null,
      status: "not_applicable",
    };
  }
  const completed = new Set(
    completedMaterialIds.filter((id) => eligible.has(id)),
  );
  return {
    completed_count: completed.size,
    eligible_count: eligible.size,
    percentage: round2((completed.size / eligible.size) * 100),
    status: "ok",
  };
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeQuizScore(
  score: number | null,
  maxScore: number | null,
): number | null {
  if (
    score === null ||
    maxScore === null ||
    !Number.isFinite(score) ||
    !Number.isFinite(maxScore) ||
    maxScore <= 0 ||
    score < 0 ||
    score > maxScore
  ) {
    return null;
  }
  return round2((100 * score) / maxScore);
}

export function computeGradePercentage(
  grade: number | null,
  maxGrade: number | null,
): number | null {
  if (
    grade === null ||
    maxGrade === null ||
    !Number.isFinite(grade) ||
    !Number.isFinite(maxGrade) ||
    maxGrade <= 0 ||
    grade < 0 ||
    grade > maxGrade
  ) {
    return null;
  }
  return round2((100 * grade) / maxGrade);
}

function inWindow(iso: string | null, from?: string, to?: string): boolean {
  if (!iso) return false;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;
  if (from) {
    const f = Date.parse(from);
    if (!Number.isNaN(f) && ts < f) return false;
  }
  if (to) {
    const t = Date.parse(to);
    if (!Number.isNaN(t) && ts >= t) return false;
  }
  return true;
}

export interface GroupQuizAverageResult {
  average_pct: number | null;
  scored_students: number;
  roster_size: number;
  excluded_invalid_count: number;
  per_student_averages: Array<{
    student_id: string;
    average_pct: number;
    scored_quizzes: number;
  }>;
}

export function computeGroupQuizAverage(
  attempts: QuizAttemptRecord[],
  rosterSize: number,
  period: SummaryFilter = {},
): GroupQuizAverageResult {
  // Pick latest eligible completed attempt per (student_id, quiz_id) in [from, to).
  const latestByStudentQuiz = new Map<string, { attempt: QuizAttemptRecord; pct: number }>();
  let excludedInvalidCount = 0;

  for (const attempt of attempts) {
    if (attempt.status !== "submitted") continue;
    if (period.course_id && attempt.course_id !== period.course_id) continue;
    if (!inWindow(attempt.submitted_at, period.from, period.to)) continue;

    const pct = normalizeQuizScore(attempt.score, attempt.max_score);
    if (pct === null) {
      excludedInvalidCount += 1;
      continue;
    }

    const key = `${attempt.student_id}::${attempt.quiz_id}`;
    const existing = latestByStudentQuiz.get(key);
    if (
      !existing ||
      Date.parse(attempt.submitted_at ?? "") > Date.parse(existing.attempt.submitted_at ?? "")
    ) {
      latestByStudentQuiz.set(key, { attempt, pct });
    }
  }

  const perStudent = new Map<string, number[]>();
  for (const { attempt, pct } of latestByStudentQuiz.values()) {
    const list = perStudent.get(attempt.student_id) ?? [];
    list.push(pct);
    perStudent.set(attempt.student_id, list);
  }

  const perStudentAverages = Array.from(perStudent.entries())
    .map(([student_id, scores]) => ({
      student_id,
      average_pct: round2(scores.reduce((sum, n) => sum + n, 0) / scores.length),
      scored_quizzes: scores.length,
    }))
    .sort((a, b) => a.student_id.localeCompare(b.student_id));

  const averagePct =
    perStudentAverages.length > 0
      ? round2(
          perStudentAverages.reduce((sum, s) => sum + s.average_pct, 0) /
            perStudentAverages.length,
        )
      : null;

  return {
    average_pct: averagePct,
    scored_students: perStudentAverages.length,
    roster_size: rosterSize,
    excluded_invalid_count: excludedInvalidCount,
    per_student_averages: perStudentAverages,
  };
}

export interface ScoredQuestionResponse {
  question_id: string;
  topic_id: string;
  topic_name?: string;
  awarded_points: number;
  available_points: number;
  scored_at: string;
}

export interface TopicMasteryEntry {
  topic_id: string;
  topic_name: string;
  mastery_pct: number | null;
  distinct_questions: number;
  status: "weak" | "ok" | "insufficient_evidence";
  explanation: string;
}

export function computeTopicMastery(
  responses: ScoredQuestionResponse[],
): TopicMasteryEntry[] {
  // Latest eligible scored response per distinct question.
  const latestByQuestion = new Map<string, ScoredQuestionResponse>();
  for (const resp of responses) {
    if (
      !Number.isFinite(resp.available_points) ||
      !Number.isFinite(resp.awarded_points) ||
      resp.available_points <= 0 ||
      resp.awarded_points < 0 ||
      resp.awarded_points > resp.available_points
    ) {
      continue;
    }
    const prev = latestByQuestion.get(resp.question_id);
    if (!prev || Date.parse(resp.scored_at) >= Date.parse(prev.scored_at)) {
      latestByQuestion.set(resp.question_id, resp);
    }
  }

  const byTopic = new Map<
    string,
    { name: string; awarded: number; available: number; questions: Set<string> }
  >();

  for (const resp of latestByQuestion.values()) {
    const entry = byTopic.get(resp.topic_id) ?? {
      name: resp.topic_name ?? resp.topic_id,
      awarded: 0,
      available: 0,
      questions: new Set<string>(),
    };
    entry.awarded += resp.awarded_points;
    entry.available += resp.available_points;
    entry.questions.add(resp.question_id);
    byTopic.set(resp.topic_id, entry);
  }

  return Array.from(byTopic.entries())
    .map(([topic_id, data]): TopicMasteryEntry => {
      const count = data.questions.size;
      if (count < 3 || data.available <= 0) {
        return {
          topic_id,
          topic_name: data.name,
          mastery_pct: null,
          distinct_questions: count,
          status: "insufficient_evidence",
          explanation: `Insufficient evidence: ${count} distinct scored question(s); at least 3 are required.`,
        };
      }
      const masteryPct = round2((data.awarded / data.available) * 100);
      const isWeak = masteryPct < 60;
      return {
        topic_id,
        topic_name: data.name,
        mastery_pct: masteryPct,
        distinct_questions: count,
        status: isWeak ? "weak" : "ok",
        explanation: isWeak
          ? `Mastery ${masteryPct}% across ${count} scored questions (below 60% threshold).`
          : `Mastery ${masteryPct}% across ${count} scored questions.`,
      };
    })
    .sort((a, b) => a.topic_id.localeCompare(b.topic_id));
}

export interface StudentLearningRiskInput {
  student_id: string;
  quiz_average: number | null;
  scored_quizzes: number;
  overdue_required: number;
}

export function computeLearningRiskCandidates(
  courseId: string,
  students: StudentLearningRiskInput[],
): AnalyticsEventPayload<GroupRiskItem> {
  const items: GroupRiskItem[] = [];

  for (const s of students) {
    const lowQuiz =
      s.scored_quizzes >= 3 && s.quiz_average !== null && s.quiz_average < 60;
    const overdue = s.overdue_required >= 2;

    if (!lowQuiz && !overdue) continue;

    const reason: GroupRiskItem["reason"] =
      lowQuiz && overdue
        ? "quiz_average_below_60_and_overdue_assignments"
        : lowQuiz
          ? "quiz_average_below_60"
          : "overdue_assignments";

    items.push({
      student_id: s.student_id,
      reason,
      quiz_average: s.quiz_average,
      scored_quizzes: s.scored_quizzes,
      overdue_required: s.overdue_required,
    });
  }

  return {
    student_id: null,
    course_id: courseId,
    kind: "group_risk",
    items,
    explanation:
      items.length === 0
        ? "No students meet the learning-support threshold (quiz average < 60% across >= 3 quizzes, or >= 2 overdue required assignments)."
        : `${items.length} student(s) flagged for learning support (non-misconduct indicator).`,
  };
}

export interface VariantComparisonOptions {
  quiz_id: string;
  variant_id: string;
  as_of: string;
  pass_threshold_pct?: number | null;
  scoring_version?: number | null;
  recent_days?: number;
  baseline_days?: number;
  min_students?: number;
  min_delta_pp?: number;
}

export interface VariantComparisonResult {
  quiz_id: string;
  variant_id: string;
  status: "candidate" | "no_signal" | "insufficient_comparable_evidence";
  pass_threshold_pct: number | null;
  pass_threshold: number | null;
  scoring_version: number | null;
  recent_window: {
    from: string;
    to: string;
    students: number;
    pass_rate: number | null;
  };
  baseline_window: {
    from: string;
    to: string;
    students: number;
    pass_rate: number | null;
  };
  excluded_overlap_students: number;
  excluded_incompatible_attempts: number;
  delta_pp: number | null;
  explanation: string;
  risk_event: VariantLeakRiskPayload | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function isValidIntegerScore(score: number | null, maxScore: number | null): score is number {
  return (
    score !== null &&
    maxScore !== null &&
    Number.isSafeInteger(score) &&
    Number.isSafeInteger(maxScore) &&
    maxScore > 0 &&
    score >= 0 &&
    score <= maxScore
  );
}

function meetsPassThreshold(score: number, maxScore: number, passThresholdPct: number): boolean {
  // Exact integer comparison avoids float drift such as 0.55 * 100 > 55.
  return BigInt(score) * 100n >= BigInt(passThresholdPct) * BigInt(maxScore);
}

export function computeVariantComparison(
  attempts: QuizAttemptRecord[],
  options: VariantComparisonOptions,
): VariantComparisonResult {
  const recentDays = options.recent_days ?? 7;
  const baselineDays = options.baseline_days ?? 30;
  const minStudents = options.min_students ?? 10;
  const minDeltaPp = options.min_delta_pp ?? 20;

  if (!Number.isInteger(minDeltaPp) || minDeltaPp < 1 || minDeltaPp > 100) {
    throw new RangeError("min_delta_pp must be an integer between 1 and 100");
  }

  const toMs = Date.parse(options.as_of);
  const recentFromMs = toMs - recentDays * DAY_MS;
  const baselineFromMs = recentFromMs - baselineDays * DAY_MS;

  const recentFrom = new Date(recentFromMs).toISOString();
  const recentTo = new Date(toMs).toISOString();
  const baselineFrom = new Date(baselineFromMs).toISOString();
  const baselineTo = recentFrom;

  const passThresholdPct = options.pass_threshold_pct ?? null;
  const scoringVersion = options.scoring_version ?? null;

  if (passThresholdPct !== null && (!Number.isInteger(passThresholdPct) || passThresholdPct < 1 || passThresholdPct > 100)) {
    throw new RangeError("pass_threshold_pct must be an integer between 1 and 100");
  }

  const passThresholdRatio = passThresholdPct !== null ? round2(passThresholdPct / 100) : null;

  if (passThresholdPct === null || scoringVersion === null || !Number.isInteger(scoringVersion) || scoringVersion < 1) {
    const missing: string[] = [];
    if (scoringVersion === null || !Number.isInteger(scoringVersion) || scoringVersion < 1) {
      missing.push("scoring_version");
    }
    if (passThresholdPct === null) {
      missing.push("pass_threshold_pct");
    }
    return {
      quiz_id: options.quiz_id,
      variant_id: options.variant_id,
      status: "insufficient_comparable_evidence",
      pass_threshold_pct: passThresholdPct,
      pass_threshold: passThresholdRatio,
      scoring_version: scoringVersion,
      recent_window: {
        from: recentFrom,
        to: recentTo,
        students: 0,
        pass_rate: null,
      },
      baseline_window: {
        from: baselineFrom,
        to: baselineTo,
        students: 0,
        pass_rate: null,
      },
      excluded_overlap_students: 0,
      excluded_incompatible_attempts: 0,
      delta_pp: null,
      explanation: `Insufficient comparable evidence: missing required comparable parameter(s): ${missing.join(", ")}.`,
      risk_event: null,
    };
  }

  const latestRecent = new Map<string, { attempt: QuizAttemptRecord; score: number; maxScore: number }>();
  const latestBaseline = new Map<string, { attempt: QuizAttemptRecord; score: number; maxScore: number }>();
  let excludedIncompatible = 0;

  for (const attempt of attempts) {
    if (attempt.status !== "submitted") continue;
    if (attempt.quiz_id !== options.quiz_id || attempt.variant_id !== options.variant_id) {
      continue;
    }

    const submittedMs = Date.parse(attempt.submitted_at ?? "");
    if (Number.isNaN(submittedMs)) continue;

    const inRecent = submittedMs >= recentFromMs && submittedMs < toMs;
    const inBaseline = submittedMs >= baselineFromMs && submittedMs < recentFromMs;
    if (!inRecent && !inBaseline) continue;

    if (attempt.scoring_version !== scoringVersion) {
      excludedIncompatible += 1;
      continue;
    }

    if (!isValidIntegerScore(attempt.score, attempt.max_score)) {
      excludedIncompatible += 1;
      continue;
    }

    const maxScore = attempt.max_score as number;
    const targetMap = inRecent ? latestRecent : latestBaseline;
    const prev = targetMap.get(attempt.student_id);
    if (!prev || submittedMs > Date.parse(prev.attempt.submitted_at ?? "")) {
      targetMap.set(attempt.student_id, { attempt, score: attempt.score, maxScore });
    }
  }

  // Exclude students present in the recent window from baseline to prevent overlap.
  let excludedOverlap = 0;
  for (const studentId of Array.from(latestBaseline.keys())) {
    if (latestRecent.has(studentId)) {
      latestBaseline.delete(studentId);
      excludedOverlap += 1;
    }
  }

  const countPassed = (map: Map<string, { score: number; maxScore: number }>): number => {
    let passed = 0;
    for (const entry of map.values()) {
      if (meetsPassThreshold(entry.score, entry.maxScore, passThresholdPct)) {
        passed += 1;
      }
    }
    return passed;
  };

  const recentStudents = latestRecent.size;
  const baselineStudents = latestBaseline.size;
  const recentPassed = countPassed(latestRecent);
  const baselinePassed = countPassed(latestBaseline);
  const recentPassRate = recentStudents > 0 ? round2(recentPassed / recentStudents) : null;
  const baselinePassRate = baselineStudents > 0 ? round2(baselinePassed / baselineStudents) : null;

  if (recentStudents < minStudents || baselineStudents < minStudents) {
    return {
      quiz_id: options.quiz_id,
      variant_id: options.variant_id,
      status: "insufficient_comparable_evidence",
      pass_threshold_pct: passThresholdPct,
      pass_threshold: passThresholdRatio,
      scoring_version: scoringVersion,
      recent_window: {
        from: recentFrom,
        to: recentTo,
        students: recentStudents,
        pass_rate: recentPassRate,
      },
      baseline_window: {
        from: baselineFrom,
        to: baselineTo,
        students: baselineStudents,
        pass_rate: baselinePassRate,
      },
      excluded_overlap_students: excludedOverlap,
      excluded_incompatible_attempts: excludedIncompatible,
      delta_pp: null,
      explanation: `Insufficient comparable evidence: need at least ${minStudents} distinct students in both windows (recent=${recentStudents}, baseline=${baselineStudents}, excluded_overlap=${excludedOverlap}, excluded_incompatible=${excludedIncompatible}).`,
      risk_event: null,
    };
  }

  // Exact integer decision without pre-rounding rates:
  // 100 * (recentPassed * baselineStudents - baselinePassed * recentStudents) >= minDeltaPp * recentStudents * baselineStudents
  // For minDeltaPp = 20 this simplifies to 5 * (recentPassed * baselineStudents - baselinePassed * recentStudents) >= recentStudents * baselineStudents.
  const crossNumerator =
    BigInt(recentPassed) * BigInt(baselineStudents) -
    BigInt(baselinePassed) * BigInt(recentStudents);
  const crossDenominator = BigInt(recentStudents) * BigInt(baselineStudents);
  const isCandidate = 100n * crossNumerator >= BigInt(minDeltaPp) * crossDenominator;
  const isHigh = 100n * crossNumerator >= 35n * crossDenominator;

  const exactDeltaRatio =
    (recentPassed * baselineStudents - baselinePassed * recentStudents) /
    (recentStudents * baselineStudents);
  const deltaPp = round2(exactDeltaRatio * 100);
  const displayRecentRate = recentPassRate as number;
  const displayBaselineRate = baselinePassRate as number;

  const explanation = isCandidate
    ? `Pass rate rose by ${deltaPp} percentage points (${Math.round(displayBaselineRate * 100)}% baseline, n=${baselineStudents}, to ${Math.round(displayRecentRate * 100)}% recent, n=${recentStudents}) under scoring v${scoringVersion}. Population-level hypothesis for teacher review only.`
    : `Pass rate change is ${deltaPp} percentage points (${Math.round(displayBaselineRate * 100)}% baseline, n=${baselineStudents}, to ${Math.round(displayRecentRate * 100)}% recent, n=${recentStudents}), below the ${minDeltaPp} pp review threshold.`;

  const riskEvent: VariantLeakRiskPayload | null = isCandidate
    ? {
        risk_id: deterministicVariantLeakRiskId(
          options.quiz_id,
          options.variant_id,
          scoringVersion,
          recentFrom,
          VARIANT_LEAK_MODEL_VERSION,
        ),
        target_type: "variant",
        target_id: options.variant_id,
        score: Math.min(1, round2(Math.max(0, exactDeltaRatio))),
        level: isHigh ? "high" : "medium",
        model: { name: VARIANT_LEAK_MODEL_NAME, version: VARIANT_LEAK_MODEL_VERSION },
        explanation,
        evidence: {
          quiz_id: options.quiz_id,
          variant_id: options.variant_id,
          recent_window: {
            from: recentFrom,
            to: recentTo,
            students: recentStudents,
            pass_rate: displayRecentRate,
          },
          baseline_window: {
            from: baselineFrom,
            to: baselineTo,
            students: baselineStudents,
            pass_rate: displayBaselineRate,
          },
          pass_threshold: passThresholdRatio as number,
          scoring_version: scoringVersion,
        },
      }
    : null;

  return {
    quiz_id: options.quiz_id,
    variant_id: options.variant_id,
    status: isCandidate ? "candidate" : "no_signal",
    pass_threshold_pct: passThresholdPct,
    pass_threshold: passThresholdRatio,
    scoring_version: scoringVersion,
    recent_window: {
      from: recentFrom,
      to: recentTo,
      students: recentStudents,
      pass_rate: displayRecentRate,
    },
    baseline_window: {
      from: baselineFrom,
      to: baselineTo,
      students: baselineStudents,
      pass_rate: displayBaselineRate,
    },
    excluded_overlap_students: excludedOverlap,
    excluded_incompatible_attempts: excludedIncompatible,
    delta_pp: deltaPp,
    explanation,
    risk_event: riskEvent,
  };
}
