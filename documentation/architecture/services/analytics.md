# analytics: metrics and dashboards

Read this when you work on learning metrics, dashboards or the analytics data.

| | |
|---|---|
| Status | in open pull requests #67 (consumer and summaries) and #68 (metrics and dashboard prototypes); not on main |
| Owner | Syrym |
| Code | `analytics`, Node.js and TypeScript, Express |
| Data | MongoDB database `examory_analytics` |

The service reads learning events from Kafka, stores them once per `event_id` and calculates metrics. It is not in the Compose file and has no gateway route. It runs only on a developer's machine.

## Endpoints

These stay after the merge:

| Path | For | Result | From |
|---|---|---|---|
| GET `/v1/analytics/status` | developers | processed, duplicate and rejected events per topic | #67 |
| GET `/healthz`, `/readyz` | internal | health | #67 |
| GET `/prototypes/` | developers | Chart.js pages with synthetic data | #68 |

The summary, dashboard and variant routes of both branches leave the code with T-024. The analytics API of T-110 brings them back for the student and for the teacher of the course.

## Events in

| Topic | Events |
|---|---|
| `lms.quizzes` | `quiz.started`, `quiz.answered`, `quiz.submitted` |
| `lms.submissions` | `submission.created`, `submission.updated` |
| `lms.grades` | `grade.assigned`, `risk.reviewed` |
| `lms.courses` | `material.viewed` |

The service publishes nothing. Types for `analytics.*` and `risk.variant_leak` exist in the code, but no event is sent.

## Collections

| Collections | Content |
|---|---|
| `quiz_attempts`, `quiz_answers` | attempts and saved answers |
| `submissions`, `material_completions`, `grades`, `risk_reviews` | one document per object |
| `processed_events`, `rejected_events`, `topic_statuses` | delivery and errors |

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 8090 | HTTP port |
| `MONGO_URL`, `MONGO_DB` | `mongodb://localhost:27017`, `examory_analytics` | the Compose file of #31 sets a password, so the default address fails |
| `KAFKA_BROKERS`, `KAFKA_GROUP_ID` | `localhost:9092`, `examory-analytics` | event source |
| `KAFKA_ENABLED` | `true` | `false` starts only the HTTP part |

## Known defects

- `grade.assigned` has no student id, so every grade is stored without a student.
- Times are stored and compared as text; the borders of a period are wrong.
- A new consumer group starts at the newest message, so history is missing.
- The readiness route stays green when the consumer has stopped.
- The teacher dashboard mixes invented values with real ones: a fixed course id, zero overdue work, group size from the request.
- A pass mark such as 55 % is compared with a rounding error, so an exact 55 % counts as failed.
- Live and sample answers have different shapes.
- No CI job runs the tests of this module.
- Security findings of the review are not listed here. They are in `documentation/security/private/` (local files, ask Aitbek).

## In the target (planned)

The service becomes `analytics-api`. ClickHouse replaces MongoDB and is filled from Kafka. Clients reach the data only through `analytics-api`, which checks the course. The store keeps pseudonymous ids; names are added in the answer. Every metric has a definition, a time of calculation and a minimum group size. The metric definitions and tests of #68 are the base for this.

See [analytics.md](../../product/analytics.md), [ADR-009](../decisions/ADR-009-analytics-clickhouse.md) and [privacy.md](../../security/privacy.md).
