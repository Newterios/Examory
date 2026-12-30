# T-024 #67 and #68: analytics consumer and metric engine are merged without the live endpoints

Owner: Syrym. Phase: 0. Depends on: T-008. Size: L. YouTrack: LMS-73 (related: LMS-15, LMS-16).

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
