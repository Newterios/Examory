import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  computeGradePercentage,
  computeGroupQuizAverage,
  computeLearningRiskCandidates,
  computeTopicMastery,
  computeVariantComparison,
  deterministicVariantLeakRiskId,
  materialProgress,
  normalizeQuizScore,
  RISK_NAMESPACE,
  VARIANT_LEAK_MODEL_VERSION,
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
    scoring_version: overrides.scoring_version === undefined ? 2 : overrides.scoring_version,
    started_at: "2026-12-01T10:00:00Z",
    submitted_at: overrides.submitted_at ?? "2026-12-20T10:00:00Z",
    updated_at: overrides.submitted_at ?? "2026-12-20T10:00:00Z",
  };
}

function makeWindowAttempts(
  prefix: string,
  total: number,
  passCount: number,
  submittedAt: string,
  passScore = 8,
  failScore = 4,
  maxScore = 10,
  scoringVersion: number | null = 2,
): QuizAttemptRecord[] {
  const rows: QuizAttemptRecord[] = [];
  for (let i = 1; i <= total; i++) {
    rows.push(
      makeAttempt({
        attempt_id: `${prefix}-att-${i}`,
        student_id: `${prefix}-stu-${i}`,
        score: i <= passCount ? passScore : failScore,
        max_score: maxScore,
        submitted_at: submittedAt,
        scoring_version: scoringVersion,
      }),
    );
  }
  return rows;
}

describe("T-024 Part 2 metrics engine", () => {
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

  it("marks topics with < 3 distinct questions as insufficient_evidence and excludes invalid points", () => {
    const mastery = computeTopicMastery([
      { question_id: "q1", topic_id: "t1", awarded_points: 0, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q2", topic_id: "t1", awarded_points: 1, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q3", topic_id: "t1", awarded_points: 1, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      // Invalid responses that must be ignored:
      { question_id: "q_over", topic_id: "t1", awarded_points: 5, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q_nan", topic_id: "t1", awarded_points: Number.NaN, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q_inf", topic_id: "t1", awarded_points: 1, available_points: Number.POSITIVE_INFINITY, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q4", topic_id: "t2", awarded_points: 2, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q5", topic_id: "t2", awarded_points: 2, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
      { question_id: "q6_over", topic_id: "t2", awarded_points: 3, available_points: 2, scored_at: "2026-12-10T10:00:00Z" },
    ]);

    const t1 = mastery.find((m) => m.topic_id === "t1");
    const t2 = mastery.find((m) => m.topic_id === "t2");
    expect(t1?.status).toBe("weak");
    expect(t1?.distinct_questions).toBe(3);
    expect(t1?.mastery_pct).toBe(33.33);
    expect(t2?.status).toBe("insufficient_evidence");
    expect(t2?.distinct_questions).toBe(2);
    expect(t2?.mastery_pct).toBeNull();
  });

  it("emits analytics.group_risk shape only when thresholds are met", () => {
    const payload = computeLearningRiskCandidates("c_10", [
      { student_id: "s1", quiz_average: 55, scored_quizzes: 2, overdue_required: 1 },
      { student_id: "s2", quiz_average: 52, scored_quizzes: 3, overdue_required: 0 },
      { student_id: "s3", quiz_average: 75, scored_quizzes: 4, overdue_required: 2 },
      { student_id: "s4", quiz_average: 48, scored_quizzes: 3, overdue_required: 3 },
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

  it("decides variant comparison with exact integer math (27/40 vs 16/33 -> no_signal, 23/40 vs 6/16 -> candidate)", () => {
    const asOf = "2026-12-26T00:00:00Z";

    // Old rounded code computed round2(27/40)=0.68 and round2(16/33)=0.48 -> delta=20 (false candidate).
    const noSignalAttempts = [
      ...makeWindowAttempts("base", 33, 16, "2026-12-01T10:00:00Z"),
      ...makeWindowAttempts("recent", 40, 27, "2026-12-22T10:00:00Z"),
    ];
    const noSignal = computeVariantComparison(noSignalAttempts, {
      quiz_id: "q1",
      variant_id: "v1",
      as_of: asOf,
      pass_threshold_pct: 60,
      scoring_version: 2,
    });
    expect(noSignal.status).toBe("no_signal");
    expect(noSignal.delta_pp).toBe(19.02);
    expect(noSignal.risk_event).toBeNull();

    // Exact 20 pp boundary: 23/40 (57.5%) - 6/16 (37.5%) = 20.00%.
    const candidateAttempts = [
      ...makeWindowAttempts("base", 16, 6, "2026-12-01T10:00:00Z"),
      ...makeWindowAttempts("recent", 40, 23, "2026-12-22T10:00:00Z"),
    ];
    const candidate = computeVariantComparison(candidateAttempts, {
      quiz_id: "q1",
      variant_id: "v1",
      as_of: asOf,
      pass_threshold_pct: 60,
      scoring_version: 2,
    });
    expect(candidate.status).toBe("candidate");
    expect(candidate.delta_pp).toBe(20);
    expect(candidate.risk_event).not.toBeNull();
    expect(candidate.risk_event?.target_type).toBe("variant");
    expect(candidate.risk_event?.level).toBe("medium");
  });

  it("counts exact 55% and 56% scores as passed without floating-point drift", () => {
    const asOf = "2026-12-26T00:00:00Z";

    // Pass mark 55%: 11/20 and 55/100 must pass; 54/100 must fail.
    const attempts55 = [
      ...makeWindowAttempts("base", 10, 0, "2026-12-01T10:00:00Z", 54, 54, 100),
      ...makeWindowAttempts("recent", 10, 10, "2026-12-22T10:00:00Z", 11, 0, 20),
    ];
    const res55 = computeVariantComparison(attempts55, {
      quiz_id: "q1",
      variant_id: "v1",
      as_of: asOf,
      pass_threshold_pct: 55,
      scoring_version: 2,
    });
    expect(res55.baseline_window.pass_rate).toBe(0);
    expect(res55.recent_window.pass_rate).toBe(1);
    expect(res55.status).toBe("candidate");

    // Pass mark 56%: 14/25 must pass; 55/100 must fail.
    const attempts56 = [
      ...makeWindowAttempts("base", 10, 0, "2026-12-01T10:00:00Z", 55, 55, 100),
      ...makeWindowAttempts("recent", 10, 10, "2026-12-22T10:00:00Z", 14, 0, 25),
    ];
    const res56 = computeVariantComparison(attempts56, {
      quiz_id: "q1",
      variant_id: "v1",
      as_of: asOf,
      pass_threshold_pct: 56,
      scoring_version: 2,
    });
    expect(res56.baseline_window.pass_rate).toBe(0);
    expect(res56.recent_window.pass_rate).toBe(1);
    expect(res56.status).toBe("candidate");
  });

  it("returns insufficient_comparable_evidence when scoring_version or pass_threshold_pct is missing and rejects invalid thresholds", () => {
    const asOf = "2026-12-26T00:00:00Z";
    const attempts = [
      ...makeWindowAttempts("base", 10, 2, "2026-12-01T10:00:00Z"),
      ...makeWindowAttempts("recent", 10, 9, "2026-12-22T10:00:00Z"),
    ];

    for (const opts of [
      { quiz_id: "q1", variant_id: "v1", as_of: asOf, pass_threshold_pct: 60 },
      { quiz_id: "q1", variant_id: "v1", as_of: asOf, pass_threshold_pct: 60, scoring_version: null },
      { quiz_id: "q1", variant_id: "v1", as_of: asOf, scoring_version: 2 },
      { quiz_id: "q1", variant_id: "v1", as_of: asOf, pass_threshold_pct: null, scoring_version: 2 },
    ]) {
      const res = computeVariantComparison(attempts, opts);
      expect(res.status).toBe("insufficient_comparable_evidence");
      expect(res.risk_event).toBeNull();
      expect(res.delta_pp).toBeNull();
    }

    for (const badThreshold of [0, 101, 55.5, Number.NaN]) {
      expect(() =>
        computeVariantComparison(attempts, {
          quiz_id: "q1",
          variant_id: "v1",
          as_of: asOf,
          pass_threshold_pct: badThreshold,
          scoring_version: 2,
        }),
      ).toThrow(RangeError);
    }
  });

  it("excludes overlap students and incompatible scoring_version (including null) attempts", () => {
    const asOf = "2026-12-26T00:00:00Z";
    const attempts = [
      ...makeWindowAttempts("base", 10, 5, "2026-12-01T10:00:00Z"),
      makeAttempt({
        attempt_id: "overlap-b",
        student_id: "recent-stu-1",
        score: 2,
        submitted_at: "2026-12-02T10:00:00Z",
        scoring_version: 2,
      }),
      ...makeWindowAttempts("recent", 10, 9, "2026-12-22T10:00:00Z"),
      makeAttempt({
        attempt_id: "old-v",
        student_id: "old-1",
        score: 10,
        submitted_at: "2026-12-22T10:00:00Z",
        scoring_version: 1,
      }),
      makeAttempt({
        attempt_id: "null-v",
        student_id: "null-1",
        score: 10,
        submitted_at: "2026-12-22T10:00:00Z",
        scoring_version: null,
      }),
    ];

    const res = computeVariantComparison(attempts, {
      quiz_id: "q1",
      variant_id: "v1",
      as_of: asOf,
      pass_threshold_pct: 60,
      scoring_version: 2,
    });

    expect(res.status).toBe("candidate");
    expect(res.excluded_overlap_students).toBe(1);
    expect(res.excluded_incompatible_attempts).toBe(2);
    expect(res.delta_pp).toBe(40);
    expect(res.risk_event?.level).toBe("high");
  });

  it("builds deterministic lowercase UUIDv5 risk_id matching RISK_NAMESPACE from ml/service/scoring.py", () => {
    expect(RISK_NAMESPACE).toBe("6f1c2d3e-4b5a-5c6d-8e7f-90a1b2c3d4e5");
    const windowStart = "2026-12-19T00:00:00.000Z";
    const id = deterministicVariantLeakRiskId(
      "quiz-very-long-identifier-1234567890",
      "variant-very-long-identifier-1234567890",
      2,
      windowStart,
      VARIANT_LEAK_MODEL_VERSION,
    );

    expect(id.length).toBeLessThanOrEqual(64);
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(id).toBe(
      deterministicVariantLeakRiskId(
        "quiz-very-long-identifier-1234567890",
        "variant-very-long-identifier-1234567890",
        2,
        windowStart,
        VARIANT_LEAK_MODEL_VERSION,
      ),
    );
    expect(id).not.toBe(
      deterministicVariantLeakRiskId(
        "quiz-very-long-identifier-1234567890",
        "variant-very-long-identifier-1234567890",
        3,
        windowStart,
        VARIANT_LEAK_MODEL_VERSION,
      ),
    );

    // Independently recompute RFC 4122 UUIDv5 (same algorithm as Python uuid.uuid5).
    const nsHex = RISK_NAMESPACE.replace(/-/g, "");
    const name = `risk.variant_leak:q1:v1:2:${windowStart}:${VARIANT_LEAK_MODEL_VERSION}`;
    const digest = createHash("sha1")
      .update(Buffer.from(nsHex, "hex"))
      .update(name, "utf8")
      .digest();
    const bytes = Buffer.from(digest.subarray(0, 16));
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    const h = bytes.toString("hex");
    const expected = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
    expect(deterministicVariantLeakRiskId("q1", "v1", 2, windowStart)).toBe(expected);
  });
});
