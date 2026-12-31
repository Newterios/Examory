# analytics: metrics and dashboards

Read this when you work on learning metrics, dashboards or the analytics data.

| | |
|---|---|
| Status | in open pull requests #67 (consumer) and #68 (metric engine and gated prototypes); not on main |
| Owner | Syrym |
| Code | `analytics`, Node.js and TypeScript, Express |
| Data | MongoDB database `examory_analytics` |

The service reads learning events from Kafka, stores them once per `event_id`, and contains a pure metric engine. It has no Compose service, no gateway route, and no Kafka producer. It runs only on a developer machine.

## Endpoints

| Path | For | Result | From |
|---|---|---|---|
| GET `/v1/analytics/status` | developers | processed, duplicate and rejected counts per topic | #67 |
| GET `/healthz`, `/readyz` | internal | liveness and real readiness (`GROUP_JOIN` / `CRASH` / `STOP` / `DISCONNECT`) | #67 |
| GET `/prototypes/` | developers | static Chart.js pages reading `prototypes/fixtures/*.json`, served only with `ANALYTICS_PROTOTYPES=enabled` | #68 |

The two summary routes of #67 and the two dashboard plus variant comparison routes of #68 were removed in `T-024` and return `404`. The analytics API of `T-110` replaces them.

## Events in

| Topic | Events |
|---|---|
| `lms.quizzes` | `quiz.started`, `quiz.answered` (validated and deduplicated, rows not stored), `quiz.submitted` |
| `lms.submissions` | `submission.created` (`submission.updated` handler removed until a payload contract is agreed) |
| `lms.grades` | `grade.assigned` (`student_id` stored as `null`), `risk.reviewed` (`comment` not stored) |
| `lms.courses` | `material.viewed` |

The service publishes nothing. Types for `analytics.*` and `risk.variant_leak` exist in code, and no Kafka producer exists.

## Collections

| Collections | Content |
|---|---|
| `quiz_attempts` | attempts (`scoring_version` stays `null` when absent) |
| `submissions`, `material_completions`, `grades`, `risk_reviews` | one document per object (no `comment` on `risk_reviews`, no `quiz_answers` collection) |
| `processed_events`, `rejected_events`, `topic_statuses` | delivery, full rejected raw payloads unique by `(topic, partition, offset)`, and counts |

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `ANALYTICS_HTTP_HOST` | `127.0.0.1` | HTTP bind host |
| `PORT` | `8090` | HTTP port |
| `ANALYTICS_PROTOTYPES` | `disabled` | `enabled` serves static `/prototypes` pages |
| `MONGO_URL`, `MONGO_DB` | `mongodb://localhost:27017`, `examory_analytics` | the Compose file of #31 sets a password, so the default address fails |
| `KAFKA_BROKERS`, `KAFKA_GROUP_ID` | `localhost:9092`, `examory-analytics` | event source |
| `KAFKA_ENABLED` | `true` | `false` starts only the HTTP part |

## Known limits and open items

- `grade.assigned` has no `student_id` in the event contract, so grades are stored with `student_id: null` until `T-031` or `T-110`.
- MongoDB period filter (`buildDateFilter`) compares timestamps as strings, and `upsertSubmission` / `upsertGrade` revision checks are non-atomic. Neither is repaired here because ClickHouse replaces MongoDB in `T-110` (`ADR-009`).
- Offline `npm test` runs against `MemoryAnalyticsStore` and skips `src/__tests__/integration.test.ts`. Live Docker verification (`ANALYTICS_INTEGRATION=1 npm run test:integration` against `mongo:7` and `apache/kafka:3.8.0`) passed on 2026-12-30 (50-event replay, uniqueness, `NFR-9`, `topic_statuses` defaults, `/readyz` `503 -> 200 -> 503`).
- Prototype pages (`ANALYTICS_PROTOTYPES=enabled`) were verified in headless `Chrome/159.0.8154.113` at `360x800` and `1440x900` on 2026-12-30 across all state toggles with zero horizontal overflow and zero console/network errors.
- `docs/03_architecture/schemas/` waits on `T-008` (PR #31). Two minor schema differences remain to confirm (`event_id` lowercase vs case-insensitive; optional `scoring_version` on `quiz.submitted`).
- No CI job runs `analytics/` checks yet (tracked in `T-002`).
- Private security review items in `documentation/security/private/T-024.md` are missing locally.

## In the target (planned)

The service becomes `analytics-api`. ClickHouse replaces MongoDB and is filled from Kafka. Clients reach data only through `analytics-api`, which checks course access. The store keeps pseudonymous ids; names are added in the response. Every metric has a definition, calculation time, and minimum group size.

See [analytics.md](../../product/analytics.md), [ADR-009](../decisions/ADR-009-analytics-clickhouse.md) and [privacy.md](../../security/privacy.md).
