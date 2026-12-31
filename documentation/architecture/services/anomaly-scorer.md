# anomaly-scorer: behaviour signals for quiz attempts

Read this when you work on the running behaviour detector, its input, its model file or its monitoring.

| | |
|---|---|
| Status | in open pull request #31; extensions in #40, #42, #52, #53; #39 is on hold; not on main |
| Owner | Yerdaulet |
| Code | `ml/service`, Python, one process |
| Data | PostgreSQL database `anomaly` |

The service reads quiz events, compares a finished attempt with other attempts of the same group and quiz, and publishes a signal when the score passes a threshold. The score is a rank. It says nothing about the probability of cheating. The model was trained on synthetic data and has not been checked on real students.

## What each pull request adds

| Pull request | Adds |
|---|---|
| #31 | events, waiting for peers, Isolation Forest score, signal |
| #40 | metrics and the state of one attempt |
| #42 | time evidence for each question |
| #52 | attempts with missing answers or different points, off until a version 2 model file is set |
| #53 | timing references from earlier attempts of the same quiz, off by default |
| #39 | simple quantile rules beside the forest, on hold |

## Endpoints

All are internal, on port 8081. The port is not published and not available through the gateway.

| Path | Result | From |
|---|---|---|
| GET `/healthz` | 200 while the main loop is alive | #31 |
| GET `/metrics` | Prometheus text: events, attempts by state, scoring time, delay | #40 |
| GET `/attempts/{attempt_id}/status` | `pending`, `scored`, `flagged`, `not_scorable` or `error` with a reason code | #40 |

## Events

| Direction | Topic | Event |
|---|---|---|
| in | `lms.quizzes` | `quiz.started`, `quiz.answered`, `quiz.submitted` |
| out | `ai.risk`, key is the attempt id | `risk.behavior_anomaly`, producer name `integrity` |
| in, separate worker of #53 | `lms.grades` | `risk.reviewed`, to remove confirmed attempts from the reference |

An attempt is scored 5 s plus `ANOMALY_LATENESS_SECONDS` after it was received, so that its peers of plus or minus 5 s can arrive. A temporary database error or a defect of the code on one attempt puts it off for a later try, and the others go on. The signal id is calculated from model, version and attempt, so a repeat cannot create a second signal.

## Tables

| Table | Content | From |
|---|---|---|
| `quiz_events` | raw events, once per `event_id` | #31 |
| `attempts` | state, raw score, level, reason, tries and time of the next try | #31 |
| `risk_outbox` | signals waiting for Kafka | #31 |
| `attempt_model_scores` | scores of both detectors | #39 |
| `reference_exclusions`, `quiz_reference_versions`, `quiz_reference_heads` | versioned references | #53 |

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `ANOMALY_MODEL_PATH` | required | model file, built with `make anomaly-model` |
| `ANOMALY_MODEL_SHA256` | empty | always set it: the file is a Python pickle, and loading a pickle runs code |
| `ANOMALY_LATENESS_SECONDS` | 8 | how long to wait for late events |
| `ANOMALY_LIVE_REFERENCE` (#53) | 0 | references from the same quiz |
| `ANOMALY_PUBLISH_MODEL` (#39) | `quantile_rules` | which detector publishes |

## Known defects

- Peers are not compared within 10 minutes of the deadline of an attempt, after a timeout, and when three or more students submit within 5 s. This stops the false signals of a class that ends together, but people who work together are missed there: 32 of 36 synthetic cases near the deadline. A quiz of 10 minutes or less has no peer comparison. Numbers: `ml/service/README.md`.
- #52 was built before this rule and has to take it over.
- Only complete quizzes with one point per question can be scored before #52. With #52 a nearly empty attempt looks anomalous.
- The whole group is scored again for each attempt: 142 s for a group of 300 in a local measurement of the review.
- #53: one teacher confirmation can switch the detector off for the quiz until the next hourly rebuild, and a suppressed attempt is shown as `scored`.
- #39: the rules do not keep their nominal 5 % on another quiz, because the ranks come from the generator.

## Calibration

The study on branch `LMS-49-rule-calibration-poc` has no pull request yet. On simulated data, with 12 % cheating and 120 reference students, the calibrated rule C3 had 2.5 % false positives and found 13.4 % of the cases. More results: [results-today.md](../../ml/results-today.md).

## In the target (planned)

- A detector states its false-positive rate, keeps it on an unseen quiz, or abstains, see [ADR-019](../decisions/ADR-019-ml-calibrated.md).
- States "not enough data" and "abstained" are visible to the teacher and never mean "honest".
- Models are signed ONNX or safetensors files. A model goes through shadow mode before it publishes.
- The service has no permission and no route to `gradebook`. Its signals go to `integrity-review`.

See [plan.md](../../ml/plan.md) and [serving.md](../../ml/serving.md).
