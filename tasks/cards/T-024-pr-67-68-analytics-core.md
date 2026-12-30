# T-024 #67 and #68: analytics consumer and metric engine are merged without the live endpoints

Owner: Syrym. Phase: 0. Depends on: T-008. Size: L. YouTrack: LMS-15, LMS-16.

## Goal

The analytics consumer reads history from the start, follows the event contract, survives a malformed event and reports its real state. The metric engine decides on exact counts and is tested. The live endpoints return with the analytics API of T-110.

## Read

- `analytics/src/consumer/kafkaConsumer.ts`, `analytics/src/consumer/processor.ts`
- `analytics/src/contracts/events.ts`
- `analytics/src/metrics/engine.ts` (branch of #68)
- `docs/03_architecture/events.md`
- `documentation/architecture/services/analytics.md`
- `documentation/security/private/T-024.md` (local file, ask Aitbek when it is missing)

## Do

#67 is branch `LMS-15-analytics-skeleton`, base `main`. #68 is `LMS-16-metrics-and-dashboards`, base #67; change its base to `main` after #67 is merged. First bring `origin/main` into each branch (`git merge origin/main`): the board, the rules and the git hooks come from there.

In #67:

1. Remove the student and group summary routes in `app.ts`; they return with T-110. Keep `/healthz`, `/readyz` and `/v1/analytics/status` (counts only). Listen on `127.0.0.1` unless `ANALYTICS_HTTP_HOST` says otherwise. No gateway route.
2. `fromBeginning: true` in `kafkaConsumer.ts`. With `false` a new group skips all earlier events, and `lms.courses` is kept only 90 days. Duplicates are already filtered by `event_id`.
3. Real state: `running` is set before the consumer has joined and never cleared. Set ready on `GROUP_JOIN`, clear it on `CRASH`, `STOP` and `DISCONNECT`. On `CRASH` with `restart=false` log and exit with code 1. Start HTTP first and connect the consumer in the background.
4. Malformed event: store every error that is no storage error as rejected and go on with the next event. Only storage errors are thrown. Part B of the private note has the details.
5. Rejected events keep topic, partition, offset, key, `event_id`, reason and the whole value, unique by topic, partition and offset. Now they keep 500 characters without an offset.
6. Contract. The code invents values:
   - `grade.assigned` has no `student_id` in the contract. Remove it from the Zod schema, store the row by `target_type` and `target_id`, student stays `null` until T-031 or T-110;
   - `scoring_version ?? 1`: store `null` when the event has none;
   - `submission.updated` fills attempt, kind, deadline and student with defaults. Remove the handler until a payload is agreed;
   - an envelope version other than 1 is rejected;
   - `event_id` must be a UUIDv7, times must be RFC 3339;
   - do not store `quiz.answered` rows and the comment of `risk.reviewed`. Nothing reads them (NFR-9).
7. Contract test: validate recorded example events against `docs/03_architecture/schemas` and against the Zod schemas, both must agree.
8. Start as documented: `tsx watch --env-file=.env src/index.ts` and `node --env-file=.env dist/index.js`. Set `engines` to Node 22.24 or newer, which `mongodb` 8 needs. Raise `zod` to the current version.

In #68:

9. Remove the two dashboard routes and the variant route too. They return invented values as facts: course `c_se101`, zero overdue tasks, any roster size from the query.
10. `engine.ts`, variant comparison: rates are rounded before they are subtracted. Decide with integers: `5 * (recentPass * baseN - basePass * recentN) >= recentN * baseN` for the 20-point rule. Round only for display.
11. Pass mark in floating point: `0.55 * 100` is a little more than 55, so exactly 55 % counts as failed. Take the threshold as a whole percent and compare `score * 100 >= percent * max_score`.
12. A missing scoring version or pass mark gives `insufficient_comparable_evidence`. No default of 1 or 0.6.
13. `risk_id` is longer than the 64 characters of the contract. Build a UUIDv5 from quiz, variant, scoring version, window start and model version, as `deterministic_risk_id` in `ml/service/scoring.py`.
14. Prototype pages read static files `analytics/prototypes/fixtures/student.json` and `teacher.json` with a visible label "synthetic data". The server serves `/prototypes` only with `ANALYTICS_PROTOTYPES=enabled`.
15. Text: `metrics.md` says that `risk.variant_leak` is emitted, nothing is published. Escape the pipes in its table. Correct the README about the preview and about the memory store.

## Done when

- Requests to the five removed routes give 404 in a test.
- A new group on a topic with 50 old events processes all 50 (test with a Kafka container).
- The event tests of part B of the private note pass.
- `/readyz` gives 503 before the join and after a crash.
- 27 of 40 against 16 of 33 gives `no_signal`, 23 of 40 against 6 of 16 gives `candidate`, a pass mark of 55 and 56 % counts exact results as passed.
- `npm run typecheck`, `lint`, `test` and `build` run in CI for `analytics/` and pass.
- Both pages work from fixtures without sideways scrolling at 360 px.
- #67 and #68 are merged after the owner's yes.

## Do not

- Do not repair the period filter and the revision check of the MongoDB store. ClickHouse replaces it (ADR 009, T-110). List both as known limits in the README.
- No Compose service, no gateway route, no Kafka producer.
- Learning support stays separate from misconduct signals, in data and on screen.

## Status (2026-12-30)

Code, unit tests, live Docker Kafka + MongoDB integration tests, and headless Chrome (`Chrome/159.0.8154.113`) prototype checks for #67 and #68 are complete on local branches; push and merge wait on owner approval and remaining external prerequisites.

- Part 1 (`LMS-15-analytics-skeleton`, commits `6af975c`, `f0bd21d`, `5895735`, `a3fdd0e`): summary routes removed, `/healthz` + `/readyz` + `/v1/analytics/status` kept with RFC 9457 errors, default bind `127.0.0.1`, HTTP starts before Kafka connects, `fromBeginning: true`, readiness tracks `GROUP_JOIN`/`CRASH`/`STOP`/`DISCONNECT` with exit 1 on non-restartable `CRASH`, non-storage errors rejected with full `raw_value` and `(topic, partition, offset, key, event_id)`, `StoreError` rethrown, contract fixes (`INBOUND_PAYLOAD_SCHEMAS` stored in a `Map`, `event_type` validated against `^[a-z]+(_[a-z]+)*\.[a-z]+(_[a-z]+)*$` max 64, `grade.assigned` omits `student_id`, `scoring_version` stays `null`, `submission.updated` removed, `version: 1`, UUIDv7, RFC 3339 with offset, `quiz.answered` rows and `risk.reviewed.comment` not stored), `zod` raised to `^4.6.7`, `--env-file=.env`, `engines.node >=22.24.0`.
- Live Docker integration verification (`analytics/src/__tests__/integration.test.ts`, gated by `ANALYTICS_INTEGRATION=1` so offline `npm test` skips cleanly): ran against `mongo:7` (`127.0.0.1:27018`) and `apache/kafka:3.8.0` (`127.0.0.1:19092`) on both fresh (12.7 s) and reused (10.7 s) brokers using isolated per-run topics. Fixed a real MongoDB 7 bug in `MongoAnalyticsStore.recordTopicStat` / `getTopicStatuses` where sibling counters and `last_processed_at` were omitted on insert (`f0bd21d`). Verified 50-event historical replay (`fromBeginning: true`) produced before consumer start, duplicate `event_id` idempotency (`0 -> 1` with `processed_count` unchanged at `50`), malformed `>500`-char `raw_value` + `(topic, partition, offset, key)` uniqueness (store returns `false`, `EventProcessor` does not increment `rejected_count`, direct MongoDB insert throws `code: 11000`), `topic_statuses` `0`/`null` initialization (`lms.grades` processed-only; `lms.courses` rejected-first -> processed), `NFR-9` (`quiz_answers` absent, `risk_reviews.comment` omitted), and `/readyz` `503 -> 200 -> 503` on the same stopped consumer instance.
- Part 2 (`LMS-16-metrics-and-dashboards`, merged `LMS-15` in `95e1579`): dashboard and variant comparison routes removed (all 5 removed routes return 404), `src/metrics/fixtures.ts` removed, exact integer variant comparison (`BigInt`) and exact integer pass mark (`pass_threshold_pct` integer 1..100), `insufficient_comparable_evidence` when `scoring_version` or `pass_threshold_pct` is missing, deterministic UUIDv5 `risk_id` matching `RISK_NAMESPACE` in `ml/service/scoring.py`, `computeTopicMastery` excludes `awarded_points > available_points` and non-finite values, static fixtures `analytics/prototypes/fixtures/student.json` and `teacher.json` with `Synthetic data` label, inline empty favicon (`data:,`), and HTML escaping, `/prototypes` gated behind `ANALYTICS_PROTOTYPES=enabled`, `analytics/docs/metrics.md` and `analytics/README.md` updated.
- Headless Chrome verification (`Chrome/159.0.8154.113` via CDP against `node dist/index.js` with `ANALYTICS_PROTOTYPES=enabled`, `KAFKA_ENABLED=false`, temporary `mongo:7`): checked `index.html`, `student-dashboard.html` (all 5 states: Populated, Empty, Loading, Stale, Error), and `teacher-dashboard.html` (all 6 states: Populated, Insufficient samples, Empty, Loading, Stale, Error) at both `360x800` and `1440x900`. All 24 checks passed with zero horizontal overflow (`scrollWidth <= innerWidth`, table wrappers `scrollWidth === clientWidth`), zero `console.error`/`pageerror`/failed requests/4xx responses (after adding `<link rel="icon" href="data:," />` to eliminate `/favicon.ico` 404), visible `"Synthetic data"` badge, `44 px` minimum control height, and non-empty Chart.js `<canvas>` rendering (2 student canvases, 3 teacher canvases).
- MongoDB `buildDateFilter` and `upsertSubmission`/`upsertGrade` revision checks were not changed and are listed as known limits in `analytics/README.md`.

### Remaining blocked items

- `T-008` (PR #31) is not on `main` yet, so automated cross-validation against `docs/03_architecture/schemas/` waits on `T-008`. Two schema alignment notes to confirm during `T-008` review: `event_id` regex is case-insensitive while PR #31 `envelope.schema.json` requires lowercase, and `quiz.submitted` accepts optional `scoring_version` which is not yet in PR #31's `additionalProperties: false` schema.
- CI job for `analytics/` belongs to `T-002` (`.github/workflows/ci.yml` was not modified here).
- Review and merge of #67 and #68 require owner confirmation.
