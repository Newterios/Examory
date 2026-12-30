# Analytics Metric Definitions (`LMS-16`)

Metric definitions from [`docs/04_uml/prototypes/dashboards_spec.md`](../../docs/04_uml/prototypes/dashboards_spec.md) §5 and outbound payload types from [`docs/03_architecture/events.md`](../../docs/03_architecture/events.md) §4.

All intervals are start-inclusive, end-exclusive (`[from, to)`). Timestamps are stored in UTC and displayed in `Asia/Almaty`.

Nothing is published to Kafka yet. `analytics.group_risk` and `risk.variant_leak` exist only as TypeScript types and pure metric-engine outputs. There is no Kafka producer in this service.

## 1. Metric Formulas and Boundary Conditions

| Metric | Formula | Edge / boundary rule |
|---|---|---|
| Material progress | `100 × \|completed ∩ eligible\| / \|eligible\|` | Returns `percentage: null, status: "not_applicable"` when `\|eligible\| === 0`. Repeated `material.viewed` completions count once. |
| Normalized quiz result | `100 × score / max_score` | Requires finite `max_score > 0` and `0 ≤ score ≤ max_score`. Invalid records are excluded and counted in `excluded_invalid_count`. |
| Group quiz average | Mean over students of each student's mean latest eligible attempt per quiz | Uses latest submitted attempt per `(student_id, quiz_id)` inside `[from, to)`. Reports both `scored_students` and `roster_size`. |
| Grade percentage | `100 × grade / max_grade` | Kept separate from quiz scores. Requires finite `max_grade > 0` and `0 ≤ grade ≤ max_grade`. |
| Topic mastery | `100 × Σ awarded / Σ available` over latest scored response per distinct question | Excludes non-finite values, `available_points <= 0`, `awarded_points < 0`, and `awarded_points > available_points`. Fewer than 3 distinct questions gives `"insufficient_evidence"`. Below 60% with at least 3 gives `"weak"`. |
| Submission lateness | `submitted_at > deadline_at` | Equality (`===`) is on time. |
| Learning-risk candidate (`analytics.group_risk` shape, not emitted) | `quiz_average < 60` across `≥ 3` quizzes OR `overdue_required ≥ 2` | Learning-support indicator only (`student_id: null`, group from `context.group_id`). Never mixed with academic-integrity signals. |
| Variant comparison (`risk.variant_leak` shape, not emitted) | Exact integer test: `100 * (recentPass * baseN - basePass * recentN) >= minDeltaPp * recentN * baseN` (for 20 pp: `5 * (recentPass * baseN - basePass * recentN) >= recentN * baseN`) | Contiguous non-overlapping windows: recent 7 d vs preceding 30 d. Recent-window students are excluded from baseline (`excluded_overlap_students`). Requires `≥ 10` distinct students in both windows, matching `scoring_version`, and explicit integer `pass_threshold_pct` in `1..100` tested as `score * 100 >= pass_threshold_pct * max_score`. Missing `scoring_version` or `pass_threshold_pct` returns `insufficient_comparable_evidence` with `risk_event: null`. Rounding happens only for display. Candidate `risk_id` is a deterministic UUIDv5 matching `RISK_NAMESPACE` in `ml/service/scoring.py`. |

## 2. Reference MongoDB Aggregation Pipelines

MongoDB is the temporary store until ClickHouse replaces it in `T-110` (`ADR-009`).

### Group Quiz Average (latest submitted attempt per student per quiz)

```js
db.quiz_attempts.aggregate([
  { $match: { status: "submitted", group_id: groupId, course_id: courseId, submitted_at: { $gte: from, $lt: to }, max_score: { $gt: 0 } } },
  { $sort: { submitted_at: -1 } },
  { $group: { _id: { student_id: "$student_id", quiz_id: "$quiz_id" }, latest: { $first: "$$ROOT" } } },
  { $project: { student_id: "$_id.student_id", pct: { $multiply: [100, { $divide: ["$latest.score", "$latest.max_score"] }] } } },
  { $group: { _id: "$student_id", student_avg: { $avg: "$pct" }, scored_quizzes: { $sum: 1 } } },
  { $group: { _id: null, average_pct: { $avg: "$student_avg" }, scored_students: { $sum: 1 } } }
]);
```

### Distinct Material Completions per Student

```js
db.material_completions.aggregate([
  { $match: { course_id: courseId, student_id: studentId } },
  { $group: { _id: "$module_id", completed_material_ids: { $addToSet: "$material_id" } } }
]);
```

## 3. Chart.js Dashboard Prototypes

Disabled by default. Served only when `ANALYTICS_PROTOTYPES=enabled`:

- `/prototypes/` — prototype index
- `/prototypes/student-dashboard.html` — reads static `prototypes/fixtures/student.json` (labeled synthetic data)
- `/prototypes/teacher-dashboard.html` — reads static `prototypes/fixtures/teacher.json` (labeled synthetic data)

Both pages include accessible HTML table alternatives (`NFR-14`), explicit UI state toggles (`NFR-15`), HTML escaping for dynamic text, and responsive CSS for 360 px viewports.
