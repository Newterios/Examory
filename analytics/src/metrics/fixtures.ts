export function getStudentDashboardFixture(studentId: string, courseId: string) {
  return {
    student_id: studentId,
    course_id: courseId,
    course_title: "Algorithms and Data Structures",
    synthetic_fixture: true,
    freshness: {
      refreshed_at: "2026-12-26T10:00:00.000Z",
      data_coverage_end: "2026-12-26T09:58:00.000Z",
      stale: false,
      timezone: "Asia/Almaty",
    },
    progress: {
      completed_count: 9,
      eligible_count: 14,
      percentage: 64.29,
      status: "ok" as const,
      by_module: [
        { module_id: "mod-1", title: "Complexity Analysis", completed: 4, eligible: 4, percentage: 100 },
        { module_id: "mod-2", title: "Sorting & Searching", completed: 3, eligible: 4, percentage: 75 },
        { module_id: "mod-3", title: "Graph Traversal", completed: 2, eligible: 4, percentage: 50 },
        { module_id: "mod-4", title: "Dynamic Programming", completed: 0, eligible: 2, percentage: 0 },
      ],
    },
    score_trend: [
      { label: "Quiz 1", occurred_at: "2026-12-01T10:00:00Z", percentage: 82 },
      { label: "Quiz 2", occurred_at: "2026-12-08T10:00:00Z", percentage: 74 },
      { label: "Quiz 3", occurred_at: "2026-12-15T10:00:00Z", percentage: 54 },
      { label: "Quiz 4", occurred_at: "2026-12-22T10:00:00Z", percentage: 68 },
    ],
    weak_topics: [
      {
        topic_id: "t_graphs",
        topic_name: "Graph Traversal (BFS/DFS)",
        mastery_pct: 46,
        distinct_questions: 5,
        status: "weak" as const,
        explanation: "Mastery 46% across 5 scored questions (below 60% threshold).",
      },
      {
        topic_id: "t_dp",
        topic_name: "Dynamic Programming",
        mastery_pct: null,
        distinct_questions: 2,
        status: "insufficient_evidence" as const,
        explanation: "Insufficient evidence: 2 distinct scored question(s); at least 3 are required.",
      },
    ],
    recommendations: [
      {
        material_id: "mat-bfs",
        topic_id: "t_graphs",
        title: "Breadth-First Search Walkthrough",
        reason: "Mastery 46% over 5 scored questions",
      },
      {
        material_id: "mat-dfs",
        topic_id: "t_graphs",
        title: "Cycle Detection with DFS",
        reason: "Follow-up practice for Graph Traversal",
      },
    ],
    deadlines: [
      {
        assignment_id: "a-graph-lab",
        title: "Lab 4: Graph Traversal Report",
        deadline_at: "2026-12-28T18:00:00Z",
        state: "upcoming" as const,
      },
      {
        assignment_id: "a-sort-lab",
        title: "Lab 3: Merge Sort Benchmark",
        deadline_at: "2026-12-22T18:00:00Z",
        state: "overdue" as const,
      },
    ],
  };
}

export function getTeacherDashboardFixture(groupId: string, courseId: string) {
  return {
    group_id: groupId,
    course_id: courseId,
    course_title: "Algorithms and Data Structures",
    synthetic_fixture: true,
    freshness: {
      refreshed_at: "2026-12-26T10:00:00.000Z",
      data_coverage_end: "2026-12-26T09:57:00.000Z",
      stale: false,
      timezone: "Asia/Almaty",
    },
    group_performance: {
      average_pct: 71.4,
      scored_students: 22,
      roster_size: 25,
      excluded_invalid_count: 0,
      material_completion_pct: 68.0,
      late_submissions: 4,
      distribution: [
        { bucket: "0-39%", students: 1 },
        { bucket: "40-59%", students: 4 },
        { bucket: "60-79%", students: 10 },
        { bucket: "80-100%", students: 7 },
      ],
      trend: [
        { label: "Week 1", average_pct: 66 },
        { label: "Week 2", average_pct: 70 },
        { label: "Week 3", average_pct: 68 },
        { label: "Week 4", average_pct: 74 },
      ],
    },
    learning_support: {
      student_id: null,
      course_id: courseId,
      kind: "group_risk" as const,
      explanation: "2 student(s) flagged for learning support (non-misconduct indicator).",
      items: [
        {
          student_id: "stu-014",
          reason: "quiz_average_below_60_and_overdue_assignments",
          quiz_average: 48.5,
          scored_quizzes: 4,
          overdue_required: 2,
        },
        {
          student_id: "stu-021",
          reason: "overdue_assignments",
          quiz_average: 64.0,
          scored_quizzes: 3,
          overdue_required: 2,
        },
      ],
    },
    variant_comparison: {
      quiz_id: "quiz-midterm",
      variant_id: "var-b",
      status: "candidate" as const,
      pass_threshold: 0.6,
      scoring_version: 2,
      recent_window: {
        from: "2026-12-19T00:00:00Z",
        to: "2026-12-26T00:00:00Z",
        students: 14,
        pass_rate: 0.86,
      },
      baseline_window: {
        from: "2026-11-19T00:00:00Z",
        to: "2026-12-19T00:00:00Z",
        students: 31,
        pass_rate: 0.52,
      },
      excluded_overlap_students: 2,
      excluded_incompatible_attempts: 0,
      delta_pp: 34,
      explanation:
        "Pass rate rose by 34 percentage points (52% baseline, n=31, to 86% recent, n=14) under scoring v2. Population-level hypothesis for teacher review only.",
    },
    insufficient_variant_example: {
      quiz_id: "quiz-4",
      variant_id: "var-a",
      status: "insufficient_comparable_evidence" as const,
      recent_window: { students: 6, pass_rate: 0.67 },
      baseline_window: { students: 9, pass_rate: 0.56 },
      explanation:
        "Insufficient comparable evidence: need at least 10 distinct students in both windows (recent=6, baseline=9).",
    },
  };
}
