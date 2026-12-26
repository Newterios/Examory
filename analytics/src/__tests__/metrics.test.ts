import { describe, expect, it } from "vitest";
import {
  computeGradePercentage,
  computeGroupQuizAverage,
  computeLearningRiskCandidates,
  computeTopicMastery,
  computeVariantComparison,
  materialProgress,
  normalizeQuizScore,
} from "../metrics/engine.js";
import type { QuizAttemptRecord } from "../store/types.js";

function makeAttempt(overrides: Partial<QuizAttemptRecord>): QuizAttemptRecord {
  return {
    attempt_id: overrides.attempt_id ?? "att",
    quiz_id: overrides.quiz_id ?? "q1",
    variant_id: overrides.variant_id ?? "v1",
    student_id: overrides.student_id ?? "s1",
    course_id: overrides.course_id ?? "c1",
    group_id: overrides.group_id ?? "g1",
    status: overrides.status ?? "submitted",
    question_count: 10,
    time_limit_sec: 1800,
    score: overrides.score ?? 8,
    max_score: overrides.max_score ?? 10,
    duration_ms: 60_000,
    answers_changed: 0,
    scoring_version: overrides.scoring_version ?? 1,
    started_at: "2026-12-01T10:00:00Z",
    submitted_at: overrides.submitted_at ?? "2026-12-20T10:00:00Z",
    updated_at: overrides.submitted_at ?? "2026-12-20T10:00:00Z",
  };
}

describe("LMS-16 metrics engine", () => {
  it("computes materialProgress and returns not_applicable for empty denominator", () => {
    expect(materialProgress(["m1"], [])).toEqual({
      completed_count: 0,
      eligible_count: 0,
      percentage: null,
      status: "not_applicable",
    });

    expect(materialProgress(["m1", "m1", "m_other"], ["m1", "m2", "m3", "m4"])).toEqual({
      completed_count: 1,
      eligible_count: 4,
      percentage: 25,
      status: "ok",
    });
  });

  it("normalizes quiz scores and grade percentages safely", () => {
    expect(normalizeQuizScore(8, 10)).toBe(80);
    expect(normalizeQuizScore(0, 10)).toBe(0);
    expect(normalizeQuizScore(5, 0)).toBeNull();
    expect(normalizeQuizScore(-1, 10)).toBeNull();
    expect(normalizeQuizScore(11, 10)).toBeNull();

    expect(computeGradePercentage(85, 100)).toBe(85);
    expect(computeGradePercentage(10, 0)).toBeNull();
  });

  it("computes group quiz average using latest eligible attempt per student/quiz and excludes invalid", () => {
    const res = computeGroupQuizAverage(
      [
        makeAttempt({ attempt_id: "a1", student_id: "s1", quiz_id: "q1", score: 4, max_score: 10, submitted_at: "2026-12-10T10:00:00Z" }),
        makeAttempt({ attempt_id: "a2", student_id: "s1", quiz_id: "q1", score: 8, max_score: 10, submitted_at: "2026-12-11T10:00:00Z" }),
        makeAttempt({ attempt_id: "a3", student_id: "s2", quiz_id: "q1", score: 6, max_score: 10, submitted_at: "2026-12-12T10:00:00Z" }),
        makeAttempt({ attempt_id: "a4", student_id: "s3", quiz_id: "q1", score: 5, max_score: 0, submitted_at: "2026-12-12T10:00:00Z" }),
      ],
      5,
    );

    expect(res.scored_students).toBe(2);
    expect(res.roster_size).toBe(5);
    expect(res.excluded_invalid_count).toBe(1);
    expect(res.average_pct).toBe(70);
  });

  it("marks topics with < 3 distinct questions as insufficient_evidence and < 60% as weak", () => {
    const mastery = computeTopicMastery([
      { question_id: "q1", topic_id: "t1", awarded_points: 0, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q2", topic_id: "t1", awarded_points: 1, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q3", topic_id: "t1", awarded_points: 1, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q4", topic_id: "t2", awarded_points: 2, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q5", topic_id: "t2", awarded_points: 2, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
    ]);

    const t1 = mastery.find((m) => m.topic_id === "t1");
    const t2 = mastery.find((m) => m.topic_id === "t2");
    expect(t1?.status).toBe("weak");
    expect(t1?.mastery_pct).toBe(33.33);
    expect(t2?.status).toBe("insufficient_evidence");
    expect(t2?.mastery_pct).toBeNull();
  });

  it("emits analytics.group_risk candidates only when thresholds are met", () => {
    const payload = computeLearningRiskCandidates("c_10", [
      { student_id: "s1", quiz_average: 55, scored_quizzes: 2, overdue_required: 1 }, // below min quizzes
      { student_id: "s2", quiz_average: 52, scored_quizzes: 3, overdue_required: 0 }, // low quiz
      { student_id: "s3", quiz_average: 75, scored_quizzes: 4, overdue_required: 2 }, // overdue
      { student_id: "s4", quiz_average: 48, scored_quizzes: 3, overdue_required: 3 }, // both
    ]);

    expect(payload.student_id).toBeNull();
    expect(payload.kind).toBe("group_risk");
    expect(payload.items).toHaveLength(3);
    expect(payload.items.map((i) => i.reason)).toEqual([
      "quiz_average_below_60",
      "overdue_assignments",
      "quiz_average_below_60_and_overdue_assignments",
    ]);
  });

  it("computes variant comparison with overlap exclusion, min sample, and scoring_version checks", () => {
    const asOf = "2026-12-26T00:00:00Z";
    const attempts: QuizAttemptRecord[] = [];

    // 10 baseline students (5 pass = 50%)
    for (let i = 1; i <= 10; i++) {
      attempts.push(
        makeAttempt({
          attempt_id: `b-${i}`,
          student_id: `base-${i}`,
          score: i <= 5 ? 8 : 4,
          submitted_at: "2026-12-01T10:00:00Z",
          scoring_version: 2,
        }),
      );
    }
    // 1 overlapping student in both baseline and recent (excluded from baseline!)
    attempts.push(
      makeAttempt({
        attempt_id: "overlap-b",
        student_id: "recent-1",
        score: 2,
        submitted_at: "2026-12-02T10:00:00Z",
        scoring_version: 2,
      }),
    );
    // 10 recent students (9 pass = 90% -> +40 pp candidate!)
    for (let i = 1; i <= 10; i++) {
      attempts.push(
        makeAttempt({
          attempt_id: `r-${i}`,
          student_id: `recent-${i}`,
          score: i <= 9 ? 9 : 3,
          submitted_at: "2026-12-22T10:00:00Z",
          scoring_version: 2,
        }),
      );
    }
    // 1 incompatible scoring_version attempt
    attempts.push(
      makeAttempt({
        attempt_id: "old-v",
        student_id: "old-1",
        score: 10,
        submitted_at: "2026-12-22T10:00:00Z",
        scoring_version: 1,
      }),
    );

    const candidate = computeVariantComparison(attempts, {
      quiz_id: "q1",
      variant_id: "v1",
      as_of: asOf,
      pass_threshold: 0.6,
      scoring_version: 2,
    });

    expect(candidate.status).toBe("candidate");
    expect(candidate.excluded_overlap_students).toBe(1);
    expect(candidate.excluded_incompatible_attempts).toBe(1);
    expect(candidate.delta_pp).toBe(40);
    expect(candidate.risk_event?.target_type).toBe("variant");

    // Small sample -> insufficient_comparable_evidence & null risk_event
    const insufficient = computeVariantComparison(attempts.slice(0, 5), {
      quiz_id: "q1",
      variant_id: "v1",
      as_of: asOf,
      pass_threshold: 0.6,
      scoring_version: 2,
    });
    expect(insufficient.status).toBe("insufficient_comparable_evidence");
    expect(insufficient.risk_event).toBeNull();
  });
});
