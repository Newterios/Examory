# Personalized Learning Analytics Module (`LMS-15`, `LMS-16`)

Owner: Shadiyarbek Syrym.

Node.js / TypeScript / Express service consuming `lms.quizzes`, `lms.submissions`, `lms.grades`, and `lms.courses` (per [`docs/03_architecture/events.md`](../docs/03_architecture/events.md) v0.2), deduplicating events by `event_id` in MongoDB, and containing the pure metric engine (`src/metrics/engine.ts`) plus gated Chart.js static prototypes.

The student summary, group summary, student dashboard, teacher dashboard, and variant comparison HTTP routes were removed in `T-024`. They return with the analytics API in `T-110`.

## Architecture

- `src/contracts/events.ts` — Zod v4 schemas for the common envelope (UUIDv7 `event_id`, literal `version: 1`, strict RFC 3339 timestamps with timezone offset), inbound payloads aligned with `docs/03_architecture/events.md` v0.2 and PR #31 schemas, and outbound type definitions.
- `src/metrics/engine.ts` — pure functions for material progress, normalized scores, group quiz average, topic mastery, learning-support candidates, and exact-integer variant comparison with deterministic UUIDv5 `risk_id`. Nothing is published to Kafka. See [`docs/metrics.md`](docs/metrics.md).
- `src/store/types.ts` — `AnalyticsStore` interface, `StoreError`, `MessageMetadata`, and projection records.
- `src/store/mongoStore.ts` — MongoDB driver implementation with unique indexes (`processed_events.event_id`, `rejected_events.(topic,partition,offset)`, `quiz_attempts.attempt_id`, `submissions.submission_id`, `material_completions.(student_id,course_id,material_id)`, `grades.(target_type,target_id)`, `risk_reviews.risk_id`, `topic_statuses.topic`).
- `src/store/memoryStore.ts` — in-memory test double for unit and HTTP tests only. It does not prove MongoDB index or query behavior.
- `src/consumer/processor.ts` — validation, `event_id` deduplication (`FR-39`), lateness check (`submitted_at > deadline_at`), privacy filtering (`NFR-9`), and dead-letter logging (`rejected_events`) with full raw payloads. Only `StoreError` aborts processing so Kafka can redeliver; all other errors are recorded as rejected.
- `src/consumer/kafkaConsumer.ts` — `kafkajs` consumer subscribing with `fromBeginning: true`. Readiness becomes `true` on `GROUP_JOIN` and resets to `false` on `CRASH`, `STOP`, and `DISCONNECT`. A `CRASH` with `restart === false` logs the error and exits with code 1.
- `src/http/app.ts` — Express API exposing `/healthz`, `/readyz`, and `/v1/analytics/status` with RFC 9457 (`application/problem+json`) errors (`400`, `404`, `413`, `500`), plus `/prototypes` only when `ANALYTICS_PROTOTYPES=enabled`.
- `prototypes/` — static Chart.js pages reading `prototypes/fixtures/student.json` and `prototypes/fixtures/teacher.json` with a visible synthetic data label.

## Local Setup

Requires Node.js `>=22.24.0` (needed by `mongodb` 8).

```bash
cd analytics
npm ci
cp .env.example .env
npm run dev
```

`npm run dev` runs `tsx watch --env-file=.env src/index.ts` and `npm start` runs `node --env-file=.env dist/index.js`.

| Env var | Default | Description |
|---|---|---|
| `ANALYTICS_HTTP_HOST` | `127.0.0.1` | HTTP bind host |
| `PORT` | `8090` | HTTP port |
| `ANALYTICS_PROTOTYPES` | `disabled` | Set to `enabled` to serve static `/prototypes` pages |
| `MONGO_URL` | `mongodb://localhost:27017` | MongoDB connection URL |
| `MONGO_DB` | `examory_analytics` | MongoDB database name |
| `KAFKA_BROKERS` | `localhost:9092` | Comma-separated Kafka brokers |
| `KAFKA_GROUP_ID` | `examory-analytics` | Consumer group ID |
| `KAFKA_TOPICS` | `lms.quizzes,lms.submissions,lms.grades,lms.courses` | Subscribed topics |
| `KAFKA_ENABLED` | `true` | Set `false` for HTTP-only dev |

The HTTP server starts before the Kafka consumer connects, so `/readyz` returns `503` until `GROUP_JOIN`.

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/healthz` | Liveness probe |
| `GET` | `/readyz` | Readiness probe (MongoDB + Kafka consumer `GROUP_JOIN` state) |
| `GET` | `/v1/analytics/status` | Per-topic processed, duplicate, rejected counts and `last_processed_at` (`NFR-11`) |
| `GET` | `/prototypes/*` | Static synthetic Chart.js previews, served only with `ANALYTICS_PROTOTYPES=enabled` |

Removed routes returning `404`:
- `/v1/analytics/students/:studentId/summary`
- `/v1/analytics/groups/:groupId/summary`
- `/v1/analytics/dashboards/student/:studentId`
- `/v1/analytics/dashboards/teacher/:groupId`
- `/v1/analytics/variants/:quizId/:variantId/comparison`

## Event Handling Rules

- `quiz.answered` is validated and deduplicated, and no answer rows are persisted (`NFR-9`).
- `risk.reviewed` is validated and stored without the `comment` field (`NFR-9`).
- `grade.assigned` has no `student_id` in the contract and stores `student_id: null` keyed by `(target_type, target_id)`.
- `quiz.submitted` stores `scoring_version: null` when the event omits it.
- `submission.updated` has no agreed payload contract and is acknowledged without modifying projections.
- Rejected events store `{ topic, partition, offset, key, event_id, reason, raw_value, rejected_at }` with the full `raw_value`, deduplicated by `(topic, partition, offset)`.

## Known Limits

- MongoDB period filter (`buildDateFilter` in `src/store/mongoStore.ts`) compares timestamps as strings, not `Date` values. It is not repaired here because ClickHouse replaces MongoDB in `T-110` (`ADR-009`).
- MongoDB revision checks (`upsertSubmission` and `upsertGrade` in `src/store/mongoStore.ts`) compare `Date.parse(...)` values in a non-atomic read-then-write. They are not repaired here because ClickHouse replaces MongoDB in `T-110` (`ADR-009`).
- Offline `npm test` uses `MemoryAnalyticsStore` and skips `src/__tests__/integration.test.ts`; live MongoDB 7 and Kafka 3.8.0 coverage runs via `ANALYTICS_INTEGRATION=1 npm run test:integration` (documented below).
- `docs/03_architecture/schemas/` is not on `main` yet (it arrives with `T-008`, PR #31). Two schema alignment differences remain to check with `T-008`: `event_id` regex is case-insensitive while PR #31 `envelope.schema.json` requires lowercase, and `quiz.submitted` accepts optional `scoring_version` which is not yet in PR #31's `additionalProperties: false` schema.
- `documentation/security/private/T-024.md` is missing locally, so Part B private event tests were not run.
- This service has no Compose entry, no gateway route, and no Kafka producer.

## Integration Tests (Docker)

`src/__tests__/integration.test.ts` is skipped during normal `npm test` unless `ANALYTICS_INTEGRATION=1` is set. To run it against real MongoDB 7 and Kafka 3.8.0 containers:

```bash
docker run -d --name examory-p1-mongo -p 27018:27017 mongo:7
docker run -d --name examory-p1-kafka -p 19092:9092 \
  -e KAFKA_NODE_ID=1 \
  -e KAFKA_PROCESS_ROLES=broker,controller \
  -e KAFKA_CONTROLLER_QUORUM_VOTERS=1@localhost:9093 \
  -e KAFKA_LISTENERS=PLAINTEXT://0.0.0.0:9092,CONTROLLER://0.0.0.0:9093 \
  -e KAFKA_ADVERTISED_LISTENERS=PLAINTEXT://127.0.0.1:19092 \
  -e KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT \
  -e KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER \
  -e KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1 \
  -e KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1 \
  -e KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1 \
  -e KAFKA_AUTO_CREATE_TOPICS_ENABLE=true \
  apache/kafka:3.8.0

ANALYTICS_INTEGRATION=1 MONGO_URL=mongodb://127.0.0.1:27018 KAFKA_BROKERS=127.0.0.1:19092 npm run test:integration

docker rm -f examory-p1-mongo examory-p1-kafka
```

On Windows PowerShell 5.1:

```powershell
$env:ANALYTICS_INTEGRATION = "1"
$env:MONGO_URL = "mongodb://127.0.0.1:27018"
$env:KAFKA_BROKERS = "127.0.0.1:19092"
npm.cmd run test:integration
```

The suite verifies 50-event historical replay (`fromBeginning: true`), duplicate `event_id` idempotency, full malformed payload persistence in `rejected_events` with the `(topic, partition, offset)` unique index, `topic_statuses` zero/null field initialization, `NFR-9` privacy (`quiz_answers` absent, `risk_reviews.comment` omitted), and the `/readyz` `503 -> 200 -> 503` lifecycle.

## Scripts

- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — ESLint
- `npm test` — Vitest unit and Supertest HTTP tests (skips live Docker integration suite unless `ANALYTICS_INTEGRATION=1`)
- `npm run test:integration` — Vitest live Kafka + MongoDB integration suite (requires `ANALYTICS_INTEGRATION=1`)
- `npm run build` — compile TypeScript to `dist/`
