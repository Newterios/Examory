# Personalized Learning Analytics Module (`LMS-15`, `LMS-16`)

Owner: Shadiyarbek Syrym.

Node.js / TypeScript / Express service consuming `lms.quizzes`, `lms.submissions`, `lms.grades`, and `lms.courses` (per [`docs/03_architecture/events.md`](../docs/03_architecture/events.md) v0.2), deduplicating by `event_id` in MongoDB, computing dashboard metrics (`dashboards_spec.md` §5), and serving offline Chart.js dashboard prototypes.

## Architecture

- `src/contracts/events.ts` — Zod schemas for the common envelope, inbound payloads, and outbound `analytics.*` / `risk.variant_leak` types.
- `src/store/types.ts`, `mongoStore.ts`, `memoryStore.ts` — MongoDB driver implementation with unique indexes plus an in-memory store mirroring constraints for tests.
- `src/consumer/processor.ts`, `kafkaConsumer.ts` — `kafkajs` consumer, validation, `event_id` deduplication (`FR-39`), revision reconciliation, lateness check (`submitted_at > deadline_at`), and dead-letter logging (`rejected_events`).
- `src/metrics/engine.ts`, `fixtures.ts` — metric engine (`materialProgress`, `normalizeQuizScore`, `computeGroupQuizAverage`, `computeGradePercentage`, `computeTopicMastery`, `computeLearningRiskCandidates`, `computeVariantComparison`) and synthetic fixtures.
- `src/http/app.ts` — Express API + static serving of Chart.js prototypes and offline `chart.umd.min.js`.
- `docs/metrics.md` — full metric formulas, boundary rules, and MongoDB aggregation pipelines.
- `prototypes/` — interactive Student and Teacher Dashboard prototypes (Chart.js + accessible HTML `<table>` alternatives + UI state toggles).

## Local Setup

```bash
cd analytics
npm install
cp .env.example .env
# Full mode (with MongoDB + Kafka)
npm run dev
# Prototype preview without MongoDB/Kafka: see docs/metrics.md
```

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/healthz` | Liveness probe |
| `GET` | `/readyz` | Readiness probe (MongoDB + Kafka consumer) |
| `GET` | `/v1/analytics/status` | Per-topic processed, duplicate, rejected counts and `last_processed_at` (`NFR-11`) |
| `GET` | `/v1/analytics/students/:studentId/summary?course_id=&from=&to=` | Student summary aggregates |
| `GET` | `/v1/analytics/groups/:groupId/summary?course_id=&from=&to=` | Group summary aggregates |
| `GET` | `/v1/analytics/dashboards/student/:studentId?course_id=&fixture=1` | Student dashboard payload (live or synthetic fixture) |
| `GET` | `/v1/analytics/dashboards/teacher/:groupId?course_id=&fixture=1` | Teacher dashboard payload (live or synthetic fixture) |
| `GET` | `/v1/analytics/variants/:quizId/:variantId/comparison?as_of=&pass_threshold=&scoring_version=` | Variant comparison & `risk.variant_leak` candidate check |
| `GET` | `/prototypes/` | Interactive Chart.js dashboard prototypes (offline bundle) |

## Scripts

- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — ESLint
- `npm test` — Vitest unit & Supertest HTTP tests
- `npm run build` — compile TypeScript to `dist/`
