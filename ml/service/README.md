# ml/service — anomaly scoring service (M4)

This service consumes `lms.quizzes` and stores the raw quiz events once each, in its own Postgres database `anomaly`. When an attempt is submitted and its peers can be complete, it scores the attempt with the **frozen** behavior baseline in `ml/anomaly/`, which is reused unchanged. If the score reaches the model's medium threshold, it publishes `risk.behavior_anomaly` to `ai.risk` (FR-41).

> **Security warning — the model artifact is a Python pickle.** Loading a pickle runs whatever code the file's author put in it. Only load an artifact you built yourself with `make anomaly-model` on a trusted machine. Never load one downloaded or received from someone else, and never let the model directory be writable by anyone else.
>
> The service reduces, but cannot remove, this risk:
> - it refuses a missing, non-regular or world-writable file;
> - with `ANOMALY_MODEL_SHA256` set (`make anomaly-model` writes it to `.env`), it checks the SHA-256 **before** unpickling;
> - it then checks `schema_version == 1`, the model structure and the thresholds;
> - it checks that the numpy, pandas and scikit-learn versions match the runtime;
> - the file is mounted read-only into a read-only, non-root container.

## Flow

1. **Ingest.** A record on `lms.quizzes` is parsed and validated against `docs/03_architecture/schemas` (envelope plus `quiz.*` v1). Invalid records, `quiz.submitted` events without `context.group_id`, and database data/integrity errors log a fixed rejection reason (never the payload) and acknowledge the record so a malformed record never loops forever. Valid records are inserted into `quiz_events` with `ON CONFLICT (event_id) DO NOTHING`. A `quiz.submitted` also creates a `pending` row in `attempts`. The Kafka offset is stored only after the DB commit (at-least-once delivery, idempotent storage).
2. **Readiness** (`watermark.py`). Peer features compare an attempt with peers whose submissions lie within ±5 s of event time. Readiness is governed strictly by processing time: an attempt becomes ready once `received_at + 5 s + ANOMALY_LATENESS_SECONDS` (default `8`) has passed. There is no global event-time watermark across groups, so another group's event (even with a future timestamp) cannot release an attempt before its own peers arrive. The 8 s default covers server-side timeouts arriving up to 7 s late (2 s grace + 5 s sweeper).

   Limitation: attempts are scored once; a peer delayed beyond `5 s + ANOMALY_LATENESS_SECONDS` does not trigger re-scoring.
3. **Score** (`scoring.py`).
   - The cohort is every stored attempt with the same group and quiz, which also covers the student's earlier attempts (score-delta history).
   - **Deadline and crowd guard (T-007).** Before calling frozen `build_features`, the scorer selects peers:
     - If the target ended with `reason = timed_out`, within 600 s of `deadline_at` (or after it), or in a crowd of ≥3 distinct students of the same cohort+variant submitting within ±5 s, only the student's own attempts are passed to `build_features`. Score-delta history stays intact, peer features are zero, `synchronous_with` is `[]`, and any produced signal records `evidence.features.peer_comparison` (`skipped_timed_out`, `skipped_near_deadline`, or `skipped_crowd`).
     - Otherwise, the student's own attempts and peers that did not end on timeout or near their deadline are passed. Legacy events without `deadline_at` use `reason` and the crowd rule only.
   - Temporary database errors (`psycopg.OperationalError`, including statement and lock timeouts) keep the attempt `pending` with exponential backoff (`tries`, `retry_at`, `last_error`) instead of marking it `not_scorable`; `pending()` skips rows whose `retry_at` is in the future. Data errors mark `not_scorable` and log only `error_type`. An unexpected error, which means a defect of our code, defers only that attempt in the same way and logs an error, so the other attempts are scored and this one is scored after the repair. Other database errors, for example a missing table, stop the process.
4. **Emit.**
   - A raw score ≥ the medium threshold yields `to_risk_event.risk_event(...)`. The service sets the deterministic `risk_id`, adds per-question timing observations (`per_question`), and records T-007 peer-comparison fields. Severity is medium/high per the artifact thresholds, and the explanation is the frozen list of marginal outliers.
   - `risk_id` is replaced by a deterministic UUIDv5 of model name, artifact version and attempt id, so re-processing can never create a second signal.
   - Before schema validation, `evidence.features.synchronous_with` is deduplicated, sorted lexicographically and capped at 500 ids, with the full count stored in `evidence.features.synchronous_count`.
   - The event is validated against `risk.behavior_anomaly.v1.schema.json` and stored in `risk_outbox` in the same transaction that marks the attempt `flagged`. Below the threshold the attempt is marked `scored` (level `low`) and no event is published (events.md: absence of a risk is not evidence of integrity).
5. **Publish.** Outbox rows go to `ai.risk` through an idempotent producer (acks=all), keyed by the target attempt id, and are marked once the broker acknowledges them. On a crash the same bytes, with the same `event_id`, are re-sent; grading deduplicates by `event_id` and `risk_id`.

### Deployment order

`anomaly-scorer` validates incoming events with `additionalProperties: false` and rejects unknown payload fields. Always deploy and start the updated `anomaly-scorer` (with the new `quiz.submitted.v1.schema.json` accepting `deadline_at`) **before** deploying `quizzes` with `deadline_at` enabled.

### Synthetic deadline measurement (T-007)

All numbers below are **synthetic** (project generator, fixed seeds: train 300 students seed 42, honest 400 students × 3 attempts seed 101, shift seed 7, collusion 400 students seed 102) and make no claim about real students. Reproduced with `python -m ml.service.deadline_eval` using `near_deadline = 600 s` and `crowd_min = 3` distinct students in ±5 s:

| Scenario (400 honest final attempts, synthetic) | Baseline (no guard) | Guarded (with `deadline_at`) | Guarded (no `deadline_at`) |
|---|---:|---:|---:|
| `as_generated` | 36/400 | 34/400 | 34/400 |
| `common_end` | 380/400 | 3/400 | 3/400 |
| `auto_submit_0_1.5s` | 380/400 | 3/400 | 3/400 |
| `spread_1m` | 324/400 | 3/400 | 33/400 |
| `spread_2m` | 240/400 | 3/400 | 85/400 |
| `spread_5m` | 137/400 | 3/400 | 92/400 |
| `spread_10m` | 74/400 | 3/400 | 58/400 |

**What is lost (synthetic):** on the collusion benchmark (36 generated synchronous collusion attempts), **32/36** are flagged away from the deadline and **0/36** when submitting within 10 minutes of `deadline_at` (**32/36 lost**), because peer comparison is skipped near the deadline.

### Input contract of the frozen pipeline v1

`read_attempts` was written for the synthetic generator. Live attempts are scorable only if all of the following hold:
- every question is answered;
- each question is worth exactly 1 point, so `max_score` equals the number of questions;
- the payload keys are exactly the v1 sets. The additive `quiz.submitted.reason` and `quiz.submitted.deadline_at` fields are dropped before scoring.

Attempts that break these rules are recorded as `not_scorable` and never crash the batch. Event timestamps must agree with `duration_ms` to the millisecond; the quizzes service guarantees this by truncating its clock to milliseconds.

### Per-question observations for teachers

The scorer adds one row to `payload.evidence.features.per_question` for each question in a flagged attempt. Rows use the student's zero-based variant order. Each row reports the first saved answer's time since display, the numeric cutoff used by `fast_answer_fraction`, whether the first answer was strictly faster than that cutoff, and whether the student later changed the answer.

`make anomaly-model` runs the frozen trainer once. The service packaging step uses the same verified CSV and normal training groups to compute medians of first-answer times. It stores the medians in the SHA-pinned model alongside the existing tenth-percentile cutoffs. A quiz, variant and question with at least 30 normal training observations gets an item median. All other questions use the pooled training median, including live question IDs absent from training. Existing artifacts still supply the original cutoff. For those artifacts, the row reports `reference_median_ms: null` with `reference_scope: "unavailable"`.

The optional v1 field and its units are documented in [the event contract](../../docs/03_architecture/events.md#riskbehavior_anomaly). Refresh the consumer's embedded copy with `make sync-schemas` after changing the canonical schema.

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `ANOMALY_MODEL_PATH` | — (required) | the service refuses to start without a valid artifact |
| `ANOMALY_MODEL_SHA256` | empty | strongly recommended; checked before unpickling. A warning is logged when it is unset. |
| `ANOMALY_DATABASE_URL` | — (required, secret) | role `anomaly_svc`, database `anomaly` (tables are created at start under an advisory lock) |
| `ANOMALY_KAFKA_BROKERS` | — (required) | |
| `ANOMALY_CONSUMER_GROUP` | `anomaly-scorer` | |
| `ANOMALY_LATENESS_SECONDS` | `8` | processing-time lateness bound after `received_at + 5 s` (covers 2 s grace + 5 s sweeper) |
| `ANOMALY_SCHEMA_DIR` | found from the repository | `/app/schemas` in the image |
| `ANOMALY_HEALTH_PORT` | `8081` | Internal listener for liveness, metrics and attempt status. Compose keeps this port inside its network. |
| `ANOMALY_LOG_LEVEL` | `INFO` | JSON logs; payloads, answers and secrets are never logged |

## Run and test

```bash
make anomaly-model      # builds the image, then generates data (generator, 2000 students, seed 42),
                        # splits and trains INSIDE the image (same library versions as runtime) into
                        # ml/service/model/ (git-ignored), and pins the SHA-256 in .env
docker compose up -d --build anomaly-scorer
python -m pip install -r ml/service/requirements.txt && make py-test     # unit tests (Python 3.12+)
python -m ruff check ml analytics
```

The unit tests (`ml/service/tests/test_service.py`, run with `python -m unittest`) train a small throwaway artifact (120 generator students) and use fakes:
- the watermark rule;
- idempotent ingestion and rejection of invalid input without crashing;
- scoring every generator cohort, with every produced event validated against the JSON Schema;
- the deterministic `risk_id` and no duplicate signal on re-processing;
- the severity mapping;
- publish/ack;
- live platform-shaped events (UUIDs, the `reason` field): two crafted fast, identical, synchronous attempts are flagged;
- `not_scorable` inputs;
- artifact verification: SHA pin, world-writable file, schema version, library mismatch, missing model.

## Processing status for grading (FR-28)

Call `GET /attempts/{attempt_id}/status` on the scorer's internal listener. The ID is the
`quiz.submitted` payload's `attempt_id`. An attempt enters the store when its submission
is ingested. A successful lookup returns HTTP 200 with a small JSON object.

| Status | Meaning for the caller |
|---|---|
| `pending` | The submission was received and awaits scoring. |
| `scored` | The scorer completed the assessment without opening a risk signal. |
| `flagged` | The scorer created a risk outbox record. Delivery and teacher review have their own lifecycle. |
| `not_scorable` | The model could not score this input. A bounded `reason` identifies unsupported input, missing events, a non-finite score or another limitation. |
| `error` | Processing failed. The `reason` is `scoring`, `invalid_output` or `other`. |

For example, a failed model call returns `{"status":"error","reason":"scoring"}`.
HTTP 404 means the attempt is unknown to this scorer. It may precede ingestion.
HTTP 503 means the observation could not be served. Grading should keep these
outcomes distinct from a completed assessment. Existing rows with older text
diagnostics map to the same public states. Responses omit identifiers, answers,
model evidence and internal diagnostic text. Grading must check the caller's
access to an attempt before requesting its status.

## Metrics

`GET /metrics` uses the [Prometheus text format](https://prometheus.io/docs/instrumenting/exposition_formats/).
Labels come from fixed service vocabularies. Counters and histograms cover the
current process lifetime. Gauges read durable state from PostgreSQL in a
read-only snapshot. A failed database read makes the scrape return HTTP 503.
Liveness at `/healthz` continues to track the main loop independently.

| Metric | Type | What one observation represents |
|---|---|---|
| `examory_anomaly_events_total{outcome}` | Counter | One handled Kafka record. Outcomes are `stored`, `duplicate`, `ignored` and `rejected`. A DB failure can be retried before the record is counted. |
| `examory_anomaly_attempts{status}` | Gauge | Number of stored attempts currently in each of the five public states. |
| `examory_anomaly_attempts_by_reason{status,reason}` | Gauge | Current counts for the fixed reasons under `not_scorable` and `error`. |
| `examory_anomaly_scoring_duration_seconds` | Histogram | Elapsed time from starting the cohort read to finishing the model call for one ready attempt, including failed calls. |
| `examory_anomaly_submission_to_publication_seconds` | Histogram | Time from the submitted event's `occurred_at` to the locally recorded broker acknowledgement of its risk. Only a newly marked outbox row contributes. Negative differences from clock skew are clamped to zero. |
| `examory_anomaly_watermark_lag_seconds` | Gauge | Database time minus the latest stored quiz event time, floored at zero. The value is `NaN` before the first event and increases during quiet periods. |

Scrape each process for counters and histograms. With multiple replicas sharing
one database, read the attempt gauges from one replica or take the maximum across
replicas to avoid counting the same rows twice. Publication timings reflect alerts
with acknowledged delivery. A process crash between the database commit and the
in-memory observation can lose a histogram sample. The persisted outbox still
records the acknowledgement. A delivery retried after a lost acknowledgement
uses the first acknowledgement the scorer could durably record.

With the stack running, this command reads the metrics inside the scorer's
container using the Python interpreter shipped in the image.

```sh
docker compose exec -T anomaly-scorer python -c "from urllib.request import urlopen; print(urlopen('http://127.0.0.1:8081/metrics', timeout=5).read().decode())"
```

An internal diagnostic client with curl can read both routes:

```sh
curl --fail http://anomaly-scorer:8081/metrics
curl --fail "http://anomaly-scorer:8081/attempts/${ATTEMPT_ID}/status"
```

For [D5](../../docs/07_analysis/technology_comparison.md), the scoring histogram includes
a two-second bucket. Its samples cover ready submitted attempts. A VPS load test
must measure raw answer-event latency and CPU separately to evaluate the stated
20-events-per-second target.

## Dependencies (pinned in `requirements.txt`)

- numpy, pandas, scikit-learn, datasketch: identical to `ml/requirements.txt` (the frozen pipeline and the pickle).
- `confluent-kafka` 2.16.1: maintained librdkafka client with an idempotent producer.
- `psycopg[binary]` 3.3.6.
- `jsonschema` 4.26.0: event validation.

`pip-audit -r ml/service/requirements.txt`: no known vulnerabilities (November 2026). Hashes are not pinned (no `--require-hashes`).

## Known limitations

- Attempts are scored once after `received_at + 5 s + ANOMALY_LATENESS_SECONDS`; late peers arriving after that window do not trigger re-scoring.
- Synchronous collusion finishing within 10 minutes of `deadline_at` is not flagged by peer comparison (32/36 lost in the synthetic measurement above).
- A quiz with a time limit of 10 minutes or less has no peer comparison at all, because every attempt ends near its deadline.
- Three or more students of one group and variant who submit within 5 s count as a crowd. A group of three who work together is therefore not compared, also far from the deadline. How many such groups are missed is not measured: the generator makes pairs only. The features of the attempt itself, for example answer times, are still scored in both cases.
- Only 1-point, fully answered quizzes are scorable (frozen pipeline v1).
- The demo model is trained on synthetic generator data. Item timing references do not exist for live quiz ids, so the global fast-answer threshold is used.
- The score is a relative ranking, not a probability (events.md §4). The model has not been validated on real students.
- The scoring loop uses a single database connection and rereads the cohort for each attempt. Monitoring uses at most four separate, read-only connections per process.
- Grading can query the internal status endpoint. Connecting it to a teacher-facing FR-28 view remains a grading task.
