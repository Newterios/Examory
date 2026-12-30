# T-112 Recommendations, group risk, variant leak and weak questions are computed and published

Owner: Syrym. Phase: 5. Depends on: T-089, T-100, T-110. Size: L. YouTrack: LMS-161.

## Goal

A scheduled job turns analytics data into four explained results: a recommendation, a learning-support candidate, a possible leak of a quiz variant and a weak question. Each result has a reason and a sample size, and a small or changed sample gives no conclusion. Requirements: FR-377, FR-382, FR-384.

## Read

- `docs/03_architecture/events.md`, sections 4 and 5: `analytics.*`, `risk.variant_leak`, version rules
- `analytics/src/metrics/engine.ts` (arrives with #68): `computeLearningRiskCandidates`, `computeVariantComparison`
- `documentation/product/analytics.md`: metrics and the border to integrity signals
- `documentation/ml/plan.md`, line L7
- `services/grading/internal/adapters/postgres/migrations/0003_plagiarism.sql` (arrives with #57): how a category is tied to its target type

## Do

1. Add a worker beside `analytics-api` with a schedule, a lease row in PostgreSQL database `analytics` (one active run per job) and a transactional outbox. The present code computes a result inside a GET request; remove that path.
2. `analytics.recommendation`: name a published material the student may open, the topic and the reason, for example the mastery and the number of scored questions, and the expected time in minutes (FR-382). The time is the value of the teacher in T-051, otherwise an estimate from pages or video length with the word "about". At most two materials per topic. Resolve materials through module courses. No mapping from question to topic means no recommendation.
3. `analytics.group_risk`: evaluate both rules (average below 60 % over at least 3 quizzes, at least 2 overdue required works). Overdue work comes from the assignments module with the effective deadline. The code of #67 has a third combined reason and the contract has two values: send one item per reason, or change the contract with the skill `change-contract`.
4. `risk.variant_leak`: compare the last 7 days with the 30 days before. Take the latest finished attempt per student and window, and drop students of the recent window from the baseline.
5. Decide on integers. Candidate when `5 * (recentPass * baseN - basePass * recentN) >= recentN * baseN`, and a pass when `score * 100 >= thresholdPercent * max_score` with a whole percent. Take the limits from `metric_policy`.
6. Give `insufficient_comparable_evidence` and publish nothing when a window has fewer than 10 students, or when quiz, variant, `scoring_version` or `pass_threshold` differ or are missing. Never assume version 1 or 60 %.
7. Build `risk_id` as UUIDv5 over quiz, variant, scoring version, start of the recent window and rule version. The old id is 84 characters long, the contract allows 64, and it is equal for every later leak. A new run over the same window gives the same id.
8. Validate each payload against its JSON Schema before the outbox. Write down in `analytics/docs/metrics.md` how the difference maps to `score` and `level`.
9. Extend `integrity-review`: accept category `risk.variant_leak` with target type `variant` in a new migration, show it to teachers of that course, and use the normal review with a reason. A replaced variant is a separate action of the teacher in the quiz editor.
10. Add the nightly question analysis as a Python batch job in `ml/item_analysis/`: difficulty, discrimination (two-parameter model with course priors), time, intervals, and a drift chart per variant for time and correctness. It reads ClickHouse with a read-only account and writes `item_parameters` with `n`.
11. Publish quality flags through `GET /api/analytics/v1/courses/{courseId}/quizzes/{quizId}/items` for teachers of the course. Below the minimum sample the state is "not enough data".
12. Give the weekly digest of T-100 the weak topics of each group with the number of scored questions (FR-384). A topic below the minimum sample is left out.

## Done when

- [ ] A fixture above the limits publishes one valid `risk.variant_leak`, and `integrity-review` lists it (AC-9; fails today, nothing is published).
- [ ] 9 students in a window, a changed scoring version, and a missing pass threshold each publish nothing and state the reason.
- [ ] Table tests: 27 of 40 against 16 of 33 is no candidate, 23 of 40 against 6 of 16 is one, and a pass mark of 55 % accepts exactly 11 of 20.
- [ ] Two parallel workers and a crash after the outbox insert leave one event per result.
- [ ] Parameters are recovered on the simulator at 60, 120 and 240 students with the error in a table, and a simulated leak is found with its delay in a report.
- [ ] A test proves that the worker cannot write to `lms.grades`, the gradebook or attendance.
- [ ] No published event carries a name, an answer text or a comment.

## Do not

- Do not name students in a variant signal. It is a statement about a variant.
- Do not block, replace or regrade a variant automatically.
- Do not add learning-support results to the review queue, or signals to a dashboard.
- Do not publish `analytics.grade_suggestion`, that is T-126.
