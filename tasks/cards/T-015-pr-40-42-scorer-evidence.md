# T-015 #40 and #42: scorer metrics, processing status and per-question evidence are merged

Owner: Yerdaulet. Phase: 0. Depends on: T-008. Size: M. YouTrack: LMS-65 (related: LMS-54, LMS-53).

## Goal

An operator sees why scoring failed, because the exception type is in the log and in the database. A teacher gets the time of each answer beside the signal, with a note when the reference is synthetic. The contract change has three reviews.

## Read

- `ml/service/processor.py` and `ml/service/monitoring.py` (branch of #40)
- `ml/service/evidence.py` (branch of #42)
- `docs/03_architecture/events.md` (part "risk.behavior_anomaly" and the changelog)
- `web/src/components/grading/RiskReviewDetail.tsx`
- `documentation/architecture/services/anomaly-scorer.md`

## Do

Two pull requests, #40 first.

1. #40, branch `E-05-scorer-metrics`, base `main`. It adds `GET /metrics` and `GET /attempts/{attempt_id}/status` to the internal port 8081. First merge `origin/main` into the branch. T-007 changed `processor.py` and `store.py` after this branch was written, so expect conflicts. Keep the retry of database errors from T-007 and the fixed reason codes of #40.
2. Defect: `Processor.score_ready` in `processor.py` (line 107 of the branch) logs only "scoring failed" and stores `error:scoring`. The type of the error is lost, so a failed attempt cannot be diagnosed.
   - Catch `Exception as exc`. Log `error_type` with `type(exc).__name__`, as `ml/service/__main__.py` already does. Never log the message or arguments, they can hold student ids.
   - Store the reason as `error:scoring:<TypeName>`.
   - `_PUBLIC_STATE` in `monitoring.py` compares with `detail = 'error:scoring'`. Extend it with `starts_with(detail, 'error:scoring:')`, else the new text falls into `error/other`. The endpoint still answers only `error` and `scoring`.
3. Regression tests: a scorer fake that raises `KeyError` with a student id in its text gives a log record with `error_type=KeyError`, a stored detail `error:scoring:KeyError`, the public answer `{"status":"error","reason":"scoring"}`, and the id appears nowhere. Extend `test_processing_metrics.py` and `test_monitoring.py`.
4. #42, branch `E-07-question-evidence`, base `main` after #40. First merge `origin/main` into it. It adds the optional array `evidence.features.per_question`: question index, time of the first answer, reference median and scope, fast threshold, `is_fast`, `answer_changed`. Scores and decisions do not change.
5. Conflict in the changelog of `events.md`: keep every paragraph. #43 and other branches add text at the same place.
6. Run `make sync-schemas` and compare the copy in `services/grading/internal/adapters/schemas/` with `docs/03_architecture/schemas/risk.behavior_anomaly.v1.schema.json`. They must be equal byte for byte.
7. The change is additive, so the payload stays v1. Ask all three members for a review and remove the words "pending review" of this paragraph only after the third approval.
8. Check the evidence page of T-011 with a real event: `per_question` is a table and never "[object Object]". For `reference_scope` equal to `global_train` the page says "compared with simulated data". For `unavailable` it says that there is no reference. Add the text and a test in `RiskReviewDetail.test.tsx` if T-011 did not.
9. Tell the team: run `make anomaly-model` again after the merge. An old artifact still works, but each median is `null` with scope `unavailable`.

Merging needs the owner's yes for each pull request.

## Done when

- `python -m unittest discover -s ml/service/tests -v` passes, including the test for the error type. Today `processor.py` of #40 drops the type, so that test fails.
- On the running stack `/metrics` answers with six metric families, an unknown attempt gives 404, and a stopped database gives 503 while `/healthz` stays 200.
- `make m4 && make e2e` passes and the evidence of both crafted attempts has 20 rows in `per_question`.
- The two schema copies are identical (`cmp` prints nothing).
- #42 shows three approvals, and #40 and #42 are merged.
- The page of a signal shows the table and the note about simulated data.

## Do not

- Do not edit `ml/anomaly/`. The frozen trainer is wrapped by `ml/service/train.py`.
- Port 8081 stays internal: no gateway route and no published port. Showing the status to teachers belongs to T-121.
- Do not call a threshold calibrated. For live quizzes the reference is synthetic: 8.7 s is the global threshold of the demo artifact, so a quick answer to an easy question is marked fast too.
- Partial attempts and per-quiz references belong to T-025.
