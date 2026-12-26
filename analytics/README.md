# Personalized Learning Analytics Module (`LMS-15`)

Owner: Shadiyarbek Syrym.

Node.js / TypeScript / Express service consuming `lms.quizzes`, `lms.submissions`, `lms.grades`, and `lms.courses` (per [`docs/03_architecture/events.md`](../docs/03_architecture/events.md) v0.2), deduplicating by `event_id` in MongoDB, and serving student/group summary endpoints.

## Architecture

- `src/contracts/events.ts` — Zod schemas for the common envelope, inbound payloads, and outbound `analytics.*` / `risk.variant_leak` types.
- `src/store/types.ts` — `AnalyticsStore` interface and projection records.
- `src/store/mongoStore.ts` — MongoDB driver implementation with unique indexes (`processed_events.event_id`, `quiz_attempts.attempt_id`, `submissions.submission_id`, `material_completions.(student_id,course_id,material_id)`, `grades.(target_type,target_id)`, `risk_reviews.risk_id`).
- `src/store/memoryStore.ts` — In-memory implementation mirroring MongoDB constraints for unit/HTTP tests.
- `src/consumer/processor.ts` — Validation, `event_id` deduplication (`FR-39`), revision reconciliation, lateness check (`submitted_at > deadline_at`), and dead-letter logging (`rejected_events`).
- `src/consumer/kafkaConsumer.ts` — `kafkajs` consumer subscribing to the four LMS topics.
- `src/http/app.ts` — Express API with RFC 9457 (`application/problem+json`) errors.

## Local Setup

```bash
cd analytics
npm install
cp .env.example .env
npm run dev
```

| Env var | Default | Description |
|---|---|---|
| `PORT` | `8090` | HTTP port |
| `MONGO_URL` | `mongodb://localhost:27017` | MongoDB connection URL |
| `MONGO_DB` | `examory_analytics` | MongoDB database name |
| `KAFKA_BROKERS` | `localhost:9092` | Comma-separated Kafka brokers |
| `KAFKA_GROUP_ID` | `examory-analytics` | Consumer group ID |
| `KAFKA_TOPICS` | `lms.quizzes,lms.submissions,lms.grades,lms.courses` | Subscribed topics |
| `KAFKA_ENABLED` | `true` | Set `false` for HTTP-only dev |

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/healthz` | Liveness probe |
| `GET` | `/readyz` | Readiness probe (MongoDB + Kafka consumer) |
| `GET` | `/v1/analytics/status` | Per-topic processed, duplicate, rejected counts and `last_processed_at` (`NFR-11`) |
| `GET` | `/v1/analytics/students/:studentId/summary?course_id=&from=&to=` | Student attempt, submission, completion, and grade aggregates |
| `GET` | `/v1/analytics/groups/:groupId/summary?course_id=&from=&to=` | Group attempt, submission, and grade counts |

Date intervals are start-inclusive, end-exclusive (`[from, to)`), stored in UTC, and tagged with `timezone: "Asia/Almaty"`.

## Scripts

- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — ESLint
- `npm test` — Vitest unit & Supertest HTTP tests
- `npm run build` — compile TypeScript to `dist/`
