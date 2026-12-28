# T-025 #52 and #53: partial attempts and per-quiz references are merged with an honest state

Owner: Yerdaulet. Phase: 0. Depends on: T-015. Size: L. YouTrack: LMS-74 (related: LMS-41).

## Goal

Leaving a quiz early or running out of time is no signal. An attempt that the scorer could not judge has its own state and never looks like "checked, nothing found". A confirmed case does not silence its quiz. The report states the false-positive rate on quizzes the model has not seen.

## Read

- `ml/service/scoring.py`, `ml/service/pipeline_v2.py` (branch of #52)
- `ml/service/quiz_reference.py`, `ml/service/reference_worker.py` (branch of #53)
- `ml/service/processor.py`
- `documentation/architecture/services/anomaly-scorer.md`

## Do

#52 is branch `E-14-live-input-v2`, #53 is `E-15-quiz-reference` on top of it. First merge `origin/main` into each, #52 first. Conflicts: README (keep the metrics text of #40 and the section about the v2 reader), `processor.py` (one constructor with metrics and references; ask for the reference first, then measure the time around cohort and scoring; keep the fixed error reasons of T-015).

In #52:

1. Common end: attempts closed by the server at `closes_at` get the same time and count as synchronous peers. In a measurement 398 of 400 ordinary attempts were flagged, 7 of 400 when spaced by 60 s. Use the rule of T-007 for the v2 branch of `Scorer.score` before `build_features`: such an attempt is scored without peers. Add `peer_comparison: "not_assessed"` to the evidence. `ml/anomaly` stays frozen.
2. Few answers: the model was fitted on complete attempts, so an almost empty one looks strange by itself. Of 400 ordinary attempts with 5 of 20 answers the forest flagged 58, with 1 answer 327. Return `not_scorable` with reason `too few answers` below a minimum number and share.
   - Choose the limit from a table: ordinary attempts cut to 1, 2, 3, 5, 10, 15 and 20 of 20 answers, forest and rules, both submission forms. Take the smallest share where both stay at or below 5 %. The review counted for the forest 1 to 4 of 400 at 15 answers and 11 to 21 at 10. Commit script and table.
3. `monitoring.py`: map `not scorable by pipeline v2` to `unsupported_input` and the new reason to `too_few_answers`.
4. Target `make anomaly-model-v2`: build the v2 file and set `ANOMALY_MODEL_PATH` and `ANOMALY_MODEL_SHA256` together. Now `make m4` writes the digest of the v1 file and the scorer refuses to start.
5. Correct the README line "A timeout alone cannot generate an alert".

In #53:

6. New state `not_enough_data` in `attempts.status`. Now a suppressed attempt is stored as `scored`. The table exists already, so `CREATE TABLE IF NOT EXISTS` changes nothing: replace the CHECK constraint inside `PostgresStore.migrate` under its advisory lock. Add the state with the reasons `cold_start` and `reference_rebuilding` to `_PUBLIC_STATE`, metrics and README.
7. `rebuild` selects only `scored` and `flagged`. Add `not_enough_data`, else a new quiz never collects its first 30 attempts.
8. Confirmation: `get` refuses a snapshot with a confirmed attempt, and a new one comes only by the hourly timer. After `review` stores a confirmation, rebuild this quiz at once from the same time range without the attempt, and set attempts with reason `reference_rebuilding` back to `pending`. A pinned snapshot that became invalid is unpinned with an error log and a metric.
9. Future time: one attempt dated ahead moves `source_through`, and every normal attempt is then "too early". In `rebuild` ignore `submitted_at > now()`.
10. Move the three tables of `quiz_reference.py` into `SCHEMA` of `store.py`. Two first starts at once crashed in 40 of 40 trials without the lock.
11. Compose service `anomaly-reference` with the scorer image, profile `live-reference`, restart policy, health check and clean stop on SIGTERM. The worker writes a heartbeat row. With `ANOMALY_LIVE_REFERENCE=1` and a heartbeat older than two intervals the scorer logs an error and shows it in `/metrics`.
12. CI: give the job PostgreSQL and Kafka and set `E15_TEST_DATABASE_URL` and `E15_TEST_BROKERS`, so the two skipped tests run.
13. Report in `ml/experiments/behavior/live_results.md`: false-positive rate and recall with the artifact that is really deployed, on 20 unseen simulated quizzes, seeds 3001 to 3020, with intervals over quizzes. Take the generator from `ml/experiments/calibration_poc/run.py` on branch `LMS-49-rule-calibration-poc`. The review measured 16.4 % (forest) and 14.5 % (rules) at 12 % anomalies, so 5 % is not reached. Say this in the first paragraph.
14. Additive evidence keys need the three approvals.

## Done when

- A group of 20 ordinary attempts closed at one second gives the same flags as the same attempts 60 s apart. Today nearly all are flagged.
- 400 ordinary attempts with 3 of 20 answers give 0 signals and the state `not_scorable` with `too_few_answers`.
- Cold quiz: `GET /attempts/{id}/status` answers `not_enough_data`, never `scored`.
- PostgreSQL test: confirm one signal, and the next obvious anomaly 5 s later is flagged. Today it is suppressed for up to an hour.
- One attempt dated 4000 days ahead does not stop the quiz.
- No test is skipped in CI, and an old database with the old CHECK migrates at start.
- `make m4 && make e2e` passes with `ANOMALY_LIVE_REFERENCE=0`. Both are merged after the owner's yes.

## Do not

- Do not switch `ANOMALY_LIVE_REFERENCE` on by default and do not change the published detector. The calibrated one is T-115.
- Never write that the 5 % limit is solved.
- A review changes only the reference, never a grade.
