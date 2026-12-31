# T-031 Event schemas and OpenAPI files are complete and checked in CI

Owner: Yerdaulet. Phase: 1. Depends on: T-022, T-023, T-024. Size: L. YouTrack: LMS-80.

## Goal

Every event type has one schema with an owner, and CI refuses a change that would break a reader. The known gaps of the contract are closed by its own version rules. Every service has an OpenAPI 3.1 file that a test compares with its real routes, so web, CLI and MCP can generate their clients. Requirements: FR-315.

## Read

- `docs/03_architecture/events.md` (sections 1, 2, 4 and 5)
- `documentation/architecture/events-and-apis.md` (topics, table of gaps, HTTP rules)
- `documentation/architecture/decisions/ADR-008-events-and-apis.md`
- `.agents/skills/change-contract/SKILL.md`
- `services/platform/eventschema/eventschema.go`
- `ml/service/schema.py`

## Do

1. First check which gaps phase 0 already closed (`git log -- docs/03_architecture`). T-022 gives the deadline one name, T-021 and T-022 take the file name out of the events, T-012 may have changed the key of `material.viewed`. Do only what is left.
2. Keep all schemas in `docs/03_architecture/schemas/`. Add `index.yaml` there: event type, version, topic, partition key, producer, owner, state (`active`, `planned`, `retired`). A test fails when a schema has no row or a row has no schema.
3. Replace hand-made copies by generated ones. `services/grading/internal/adapters/schemas/` and `services/event-collector/cmd/event-collector/schemas/` hold copies today. Extend `make sync-schemas` to all of them and let CI fail when a copy differs.
4. Tolerant reading, strict writing. The schemas say `additionalProperties: false`, and the present consumers reject an event with one new optional field. Producers keep the strict check. Consumers (`grading`, `notifications`, `ml/service/schema.py`, `ml/integrity_service`, `analytics/src/contracts/events.ts`) validate against a reader form that ignores unknown payload fields. This step goes out before step 6.
5. Compatibility check in CI: compare each schema with `origin/main`. Refused without a new version file: a removed or renamed field, a new required field, a narrower type, enum or limit. Test the checker itself with good and bad pairs.
6. Close the gaps. Additions keep version 1:
   - `grade.assigned`: optional `student_id` and `revision`;
   - `quiz.submitted`: optional `scoring_version`, `pass_threshold`, `score_released`. Analytics stops writing 1 when the version is missing;
   - deadline of an assignment: `deadline_at` in every producer and reader (T-022 renamed it); no reader looks for `due_at` in `assignment.published`;
   - `submission.created`: `text_ref` is an opaque reference, old `minio://` values are accepted.
7. New versions, because a counting rule changes: `quiz.answered` v2 and `quiz.submitted` v2. v2 has a required `delivery_mode` (`live` or `buffered`) for each answer, and counts only settled answers: 800 ms after the last change, or at once on question change, submit or page hide. For `buffered` answers the timing fields are not usable for detection. Readers accept v1 and v2; the producer of v2 is T-049.
8. Remove the kind `deepfake` from `risk.proctoring` in `events.md`. No branch produces it.
9. Write schemas for `exam.started`, `exam.ended` and `exam.agent_signal`. No link to a recording stands in an event, only an id. `exam.agent_signal` and `client.*` move to a new topic `lms.exam_telemetry` with 7 days, because the specification (section 6.2) allows 7 days and `lms.exams` keeps 90. `client.*` is published on both topics for 30 days.
10. Write the exceptions of the partition key into section 1 of `events.md` as they are in the code: `client.*` by attempt, course facts by course. Add the missing text for `assignment.published` and `file.uploaded`. Remove `submission.updated` and the promise of `quiz.variant_replaced`, which have no producer; the task that builds one adds it again.
11. `lms.quizzes` and `ai.risk` keep 365 days, the specification allows 180 days after the end of a course. Put a proposal for new values into the pull request; the three members decide.
12. Write `docs/03_architecture/openapi/<service>.v1.yaml` for auth, courses, quizzes, grading, files, assignments, event-collector and notifications: paths, parameters, bodies, problem `code` values, `ETag`, `If-Match` and `Idempotency-Key`. Internal routes under `/internal/v1` get a file of their own that is never published.
13. Add `services/platform/openapitest`. It compares the registered gin routes with the file in both directions and checks the answers of the present handler tests against it. Run `oasdiff` against `origin/main` in CI.
14. Ask for the review of all three members. Until then the changelog line says "proposal, pending review".

## Done when

- A test sends every consumer an event with one unknown optional field and it is accepted. Today the scorer and `grading` reject it.
- CI is red on a branch that removes a field, adds a required field or edits a schema copy by hand, shown with test fixtures.
- Every active type has a schema, an example that validates, and a row in `index.yaml`.
- Producer and consumer tests of the same event use the same fixture files.
- Adding a route without a description, or a description without a route, fails the test of that service.
- The analytics test reads the deadline of an `assignment.published` event made by the real producer.
- `grep -ri deepfake docs/03_architecture/events.md` finds only the changelog line.
- The readers in Go, Python and TypeScript give the same answer for the shared fixtures of valid and invalid envelopes in `documentation/security/private/T-031.md` (local file, ask Aitbek when it is missing).
- The pull request has three approvals.

## Do not

- No schema registry server and no Protobuf for events (ADR-008).
- Do not produce v2 here and do not change `ml/anomaly/`.
- Do not split `lms.grades`; T-035 moves `risk.reviewed`.
- No name, e-mail, answer text, reason or file name in any event.
