# T-110 Analytics runs on ClickHouse behind an API with course scope

Owner: Syrym. Phase: 5. Depends on: T-024, T-031, T-040. Size: L. YouTrack: LMS-159.

## Goal

ClickHouse replaces MongoDB as the analytics store and is filled from Kafka. A teacher and a student get numbers only through `analytics-api`, only for their own course and group, and every number says how fresh and how complete it is. Requirements: FR-391 to FR-396.

## Read

- `documentation/product/analytics.md`: metrics, data quality states, separation from signals
- `documentation/architecture/decisions/ADR-009-analytics-clickhouse.md`
- `documentation/architecture/events-and-apis.md`: topics, gaps of the contract, API rules
- `analytics/src/metrics/engine.ts` and `analytics/src/store/mongoStore.ts` (arrive with #67 and #68)
- `docs/04_uml/prototypes/dashboards_spec.md`, sections 5 and 6

## Do

1. Add ClickHouse (26.8 LTS in the research of 28 December 2026, check the newest patch) to Compose under the profile `analytics`, pinned by digest, with three accounts: sink (insert), API (select), maintenance (delete). No port is published outside the laptop.
2. Create table `events_raw`: `event_id`, `event_type`, `version`, `occurred_at` and `ingested_at` as `DateTime64(3, 'UTC')`, `course_id`, `group_id`, `student_id`, topic, partition, offset, payload. Partition by month, order by course, quiz, time and `event_id`. Ids only, no names. Set an expiry; the term per course (180 days after its end) is applied by T-138.
3. Fill it with the ClickHouse Kafka Connect sink in exactly-once mode from the oldest offset of `lms.quizzes`, `lms.submissions`, `lms.grades`, `lms.courses`, `lms.defences`. Do not store `risk.reviewed`.
4. Treat a repeat as normal: `ReplacingMergeTree` removes duplicates late. Every query must be right before a merge, for example with `FINAL` or `argMax` by `event_id`. A later revision of a grade replaces the earlier one.
5. Put an event with an unknown version or a payload that breaks its schema into `events_rejected` with topic, partition, offset and the full value. Add a replay command.
6. Build aggregates for student and course, group, quiz and day, variant and day. Port the formulas and tests of `engine.ts`; compare unrounded integers with a threshold and round only for display.
7. Keep limits in a table `metric_policy` (key, value, course or default, version, valid from) in a small PostgreSQL database `analytics`. Start values come from the specification: 60 %, 3 quizzes, 2 overdue works, 10 students, 20 points, windows of 7 and 30 days.
8. Rebuild `analytics-api` in Node.js without a consumer in the process. Routes under `/api/analytics/v1`: `GET /me/courses/{courseId}`, `GET /courses/{courseId}/groups/{groupId}`, `GET /courses/{courseId}/variants/{variantId}/comparison`, `GET /status` for operators. Periods are `from` (included) and `to` (excluded) in RFC 3339. `course_id` is always required, because an average over several courses misleads.
9. Check the internal token (T-039) and the OpenFGA relation of course and group (T-040) before the query, and put both ids into the query itself. A foreign object gives 404. Answers carry `Cache-Control: no-store`. When OpenFGA does not answer, refuse.
10. Show a score to a student only when the contract field says it is released. A missing field means hidden, also inside a topic percentage. A teacher of the course may see it.
11. Take roster, effective deadlines and names from their owner services. A part that did not answer has the state `unavailable`, never zero.
12. Return per block: state, number of records, excluded records, `data_until`. "Late data" compares the end offset of the topic with the processed offset, because the time of the newest event cannot tell a quiet course from a stopped feed.
13. Run both stores on the same period, compare all aggregates, then remove MongoDB, its secret, `mongoStore.ts` and the variables from Compose.
14. Small groups (FR-391): below the group size in `metric_policy` the API returns `too_few_students` to people without access to single records, in the page and in the export.
15. A nightly job compares the released grades in the store with `gradebook` and lists every difference (FR-394). A difference raises a metric and corrects nothing by itself. Attendance is read from module `attendance` at each request, so it has no copy that could differ.

Edge case: `lms.courses` keeps 90 days, so older completions cannot come from Kafka. Load them once from a snapshot of module courses and mark the source.

## Done when

- [ ] A rebuild into an empty store gives the same aggregates twice, and they equal the old store on the comparison period (fails today, there is no ClickHouse).
- [ ] Sending the same 1,000 events twice changes no number, also before a merge.
- [ ] A test calls every route as another teacher, a teacher of another group, another student, an administrator and with MCP, CLI and bot tokens: no data in any answer.
- [ ] A student with a hidden quiz score finds it in no field of any answer.
- [ ] With a stopped sink the state changes to late and the last numbers stay.
- [ ] Changing a limit in `metric_policy` changes the result without a release, and the answer names the policy version.
- [ ] A command removes all rows of one student, and a query proves it.
- [ ] `docker compose config` contains no MongoDB.
- [ ] A measured p95 of both dashboards stands in the pull request. Target: 2 s, new events visible within 60 s (NFR-2).
- [ ] A programme head asks for a group below the size and gets `too_few_students` and no number; a teacher of the group gets the values.
- [ ] One grade changed on purpose in the test store appears in the nightly list, and the list of the test course is empty.

## Do not

- Do not send free queries from a client to ClickHouse, and do not use it as a source for a grade or for admission.
- Do not build screens (T-111) or publish events (T-112).
- Do not store or show risk signals here.
