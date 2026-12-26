# Analytics Metric Definitions & MongoDB Aggregation Pipelines (`LMS-16`)

Implements the metric definitions from [`docs/04_uml/prototypes/dashboards_spec.md`](../../docs/04_uml/prototypes/dashboards_spec.md) §5 and outbound event contracts from [`docs/03_architecture/events.md`](../../docs/03_architecture/events.md) §4.

All intervals are start-inclusive, end-exclusive (`[from, to)`). All timestamps are stored in UTC and displayed in **`Asia/Almaty`**.

## 1. Metric Formulas & Boundary Conditions

| Metric | Formula | Edge / boundary rule |
|---|---|---|
| Material progress | `100 × |completed ∩ eligible| / |eligible|` | Returns `percentage: null, status: "not_applicable"` when `|eligible| === 0`. Repeated `material.viewed` completions count once. |
| Normalized quiz result | `100 × score / max_score` | Requires `max_score > 0` and `0 ≤ score ≤ max_score`. Invalid records are excluded and counted in `excluded_invalid_count`. |
| Group quiz average | Mean over students of each student's mean latest eligible attempt per quiz | Uses latest submitted attempt per `(student_id, quiz_id)` inside `[from, to)`. Reports both `scored_students` and `roster_size`. |
| Grade percentage | `100 × grade / max_grade` | Kept strictly separate from quiz scores; requires `max_grade > 0`. |
| Topic mastery | `100 × Σ awarded / Σ available` over latest scored response per distinct question | Uses authoritative scored responses from `quizzes`, never timing alone. `< 3` distinct questions → `"insufficient_evidence"`. `< 60%` with `≥ 3` → `"weak"`. |
| Submission lateness | `submitted_at > deadline_at` | Equality (`===`) is on time. |
| Learning-risk candidate (`analytics.group_risk`) | `quiz_average < 60` across `≥ 3` quizzes OR `overdue_required ≥ 2` | Non-misconduct learning-support classification (`student_id: null`, group from `context.group_id`). |
| Variant comparison (`risk.variant_leak`) | `delta_pp = 100 × (recent_pass_rate − baseline_pass_rate)` | Contiguous non-overlapping windows: recent 7 d vs preceding 30 d. Recent-window students excluded from baseline (`excluded_overlap_students`). Requires `≥ 10` distinct students in **both** windows and matching `scoring_version` & `pass_threshold`. Emits `risk.variant_leak` only when `delta_pp ≥ 20`. |

## 2. Reference MongoDB Aggregation Pipelines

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

Served offline directly from the analytics Express service:
- `/prototypes/` — prototype index
- `/prototypes/student-dashboard.html` — Student Dashboard (module progress bar chart, normalized quiz score trend line chart, HTML table alternatives, weak topics, recommendations, deadlines, state switcher)
- `/prototypes/teacher-dashboard.html` — Teacher Dashboard (score distribution histogram, group trend line chart, variant comparison grouped bar chart, HTML table alternatives, learning-support candidates, state switcher)

All visualizations include accessible HTML `<table>` alternatives (`NFR-14`) and explicit state toggles (`Populated`, `Insufficient samples`, `Empty`, `Loading`, `Stale`, `Error`).
