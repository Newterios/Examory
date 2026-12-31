# 2026-12-30 T-024 Analytics consumer and metric engine hardening

Branch: `LMS-15-analytics-skeleton` (PR #67) and `LMS-16-metrics-and-dashboards` (PR #68). Pull request: open (#67, #68); local verification commits pending owner push/merge approval. Author: Syrym.

## Result

Removed all five live/synthetic summary, dashboard, and variant comparison HTTP routes so the analytics service exposes only `/healthz`, `/readyz`, `/v1/analytics/status` (counts only), and `/prototypes` behind `ANALYTICS_PROTOTYPES=enabled`. Hardened Kafka consumption (`fromBeginning: true`, real readiness lifecycle, full rejected payloads with partition/offset/key/`event_id`, `StoreError` separation), tightened event contracts and privacy filtering (`NFR-9`), upgraded Zod to `^4.6.7`, replaced floating-point variant comparison and pass-mark logic with exact `BigInt` integer math, replaced the long `risk_id` string with deterministic UUIDv5, and switched prototype pages to escaped static JSON fixtures labeled synthetic data.

## Changes

- `analytics/src/http/app.ts`, `analytics/src/config.ts`, `analytics/src/index.ts`, `analytics/.env.example`: removed 5 endpoints, bound HTTP to `ANALYTICS_HTTP_HOST || "127.0.0.1"`, started HTTP before connecting Kafka consumer, added RFC 9457 error middleware (`400`, `404`, `413`, `500`), gated `/prototypes` behind `ANALYTICS_PROTOTYPES=enabled`.
- `analytics/src/consumer/kafkaConsumer.ts`, `analytics/src/consumer/processor.ts`, `analytics/src/store/{types,memoryStore,mongoStore}.ts`: set `fromBeginning: true`, tracked readiness on `GROUP_JOIN`/`CRASH`/`STOP`/`DISCONNECT` with fatal exit on `restart === false`, kept full `raw_value` and `(topic, partition, offset, key, event_id)` unique by `(topic, partition, offset)`, rethrew only `StoreError`, dropped `quiz.answered` row storage and `risk.reviewed.comment` storage, removed `submission.updated` handler, kept `grade.assigned.student_id` and missing `scoring_version` as `null`.
- `analytics/src/contracts/events.ts`, `analytics/package.json`, `analytics/package-lock.json`: upgraded `zod` to `^4.6.7`, switched `INBOUND_PAYLOAD_SCHEMAS` to a `ReadonlyMap`, enforced `version: 1`, `event_type` snake_case pattern (`maxLength: 64`), UUIDv7 `event_id`, strict RFC 3339 timestamps with offset, removed `student_id` from `grade.assigned`, aligned active quiz and risk schemas with PR #31, added `--env-file=.env` scripts and `engines.node >=22.24.0`.
- `analytics/src/metrics/engine.ts`: removed `analytics/src/metrics/fixtures.ts`; implemented exact `BigInt` integer variant comparison and pass-mark checks (`pass_threshold_pct` integer 1..100), returned `insufficient_comparable_evidence` when `scoring_version` or `pass_threshold_pct` is missing, excluded `awarded_points > available_points` and non-finite values in `computeTopicMastery`, and generated deterministic UUIDv5 `risk_id` using `RISK_NAMESPACE` from `ml/service/scoring.py`.
- `analytics/prototypes/`: added `fixtures/student.json` and `fixtures/teacher.json`, switched scripts to fetch static JSON fixtures with HTML escaping and synthetic data labels, hardened CSS for 360 px width, and added inline empty favicon (`data:,`) to prevent `/favicon.ico` 404 responses.
- `analytics/src/store/mongoStore.ts`: fixed `recordTopicStat` / `getTopicStatuses` so newly inserted `topic_statuses` documents initialize missing counters to `0` and `last_processed_at` to `null` (discovered against real MongoDB 7).
- `analytics/docs/metrics.md`, `analytics/README.md`, `documentation/architecture/services/analytics.md`, `tasks/BOARD.md`, `tasks/cards/T-024-pr-67-68-analytics-core.md`: documented updated state, Docker integration commands, escaped table pipes, clarified nothing is published, documented MongoDB known limits and remaining blocked items.
- `analytics/src/__tests__/`: added `contracts.test.ts`, `kafkaConsumer.test.ts`, and opt-in live Docker `integration.test.ts` (`ANALYTICS_INTEGRATION=1`); updated `app.test.ts`, `processor.test.ts`, `metrics.test.ts`, and `dashboards.test.ts`.

## Decisions

- Kept MongoDB `buildDateFilter` and `upsertSubmission`/`upsertGrade` revision checks untouched as required by `T-024` (ClickHouse replaces MongoDB in `T-110`, `ADR-009`).
- Used `BigInt` for pass-mark and variant comparison decisions so exact boundaries (such as 55%, 56%, 23/40 vs 6/16, and 27/40 vs 16/33) never drift from floating-point representation or pre-rounding.
- Used `node:crypto` SHA-1 UUIDv5 matching `RISK_NAMESPACE` from `ml/service/scoring.py` (`6f1c2d3e-4b5a-5c6d-8e7f-90a1b2c3d4e5`) so no extra UUID dependency is needed.
- Kept `event_id` regex case-insensitive per Part 1 brief and kept optional `scoring_version` on `quiz.submitted`; noted both against PR #31 schemas for `T-008` review.

## Checks

| Command | Result |
|---|---|
| `ANALYTICS_INTEGRATION=1 npm.cmd run test:integration` (`mongo:7` + `apache/kafka:3.8.0`, `5895735`) | passed (fresh broker: 12.72 s; reused broker with isolated per-run topics: 10.73 s; 50-event replay, uniqueness, `NFR-9`, `topic_statuses` defaults, `/readyz` `503 -> 200 -> 503`) |
| Headless `Chrome/159.0.8154.113` CDP prototype check (`index`, `student` 5 states, `teacher` 6 states at `360x800` and `1440x900`) | passed (exit 0; 24/24 checks, zero overflow, zero console/page/network errors, `Synthetic data` visible, Chart.js canvases rendered) |
| `npm.cmd run typecheck` (Part 1 `6af975c`, `5895735`, Part 2 `LMS-16`) | passed (exit 0) |
| `npm.cmd run lint` (Part 1 `6af975c`, `5895735`, Part 2 `LMS-16`) | passed (exit 0) |
| `npm.cmd test` (Part 1 `a3fdd0e`) | passed (4 passed, 1 skipped; 22 passed, 1 skipped) |
| `npm.cmd test` (Part 2 `LMS-16`) | passed (6 passed, 1 skipped; 35 passed, 1 skipped) |
| `npm.cmd run build` (Part 1 `6af975c`, `5895735`, Part 2 `LMS-16`) | passed (exit 0) |
| `node scripts/ai/check.mjs` (Part 1 `6af975c`, `5895735`, Part 2 `LMS-16`) | passed (`ok: 151 tasks; 11 visible skills, 3090 characters in every session`) |

## Left open

- `T-008` (PR #31) JSON Schema cross-validation on `main` (`docs/03_architecture/schemas/`).
- CI job for `analytics/` (`T-002`) and owner approval before merge of #67 and #68.
