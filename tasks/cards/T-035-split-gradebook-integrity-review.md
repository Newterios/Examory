# T-035 Grades and risk signals live in two services

Owner: Yerdaulet. Phase: 1. Depends on: T-020, T-030, T-032. Size: L. YouTrack: LMS-84.

## Goal

Grades and risk signals no longer share a process, a database account or a topic. Service `gradebook` holds grades only, service `integrity-review` holds signals and reviews only, and a fault in one cannot reach the other. Requirements: FR-351.

## Read

- `documentation/architecture/decisions/ADR-004-grade-ledger.md`
- `documentation/architecture/migration.md` (step 4)
- `documentation/security/invariants.md` (INV-01, INV-02, INV-07, INV-08)
- `services/grading/internal/app/service.go`
- `services/grading/internal/adapters/postgres/migrations/0002_grades.sql`
- `services/grading/cmd/grading/main.go`

## Do

1. Inside `services/grading` first make two packages without imports between them: grades (`grades.go` in `app`, `domain`, `adapters`) and signals (`risk.go`, review, ingest). All tests stay green. This is the first commit.
2. Create `services/gradebook` from the grade part and rename the rest to `services/integrity-review`, both with `git mv`.
3. Two databases with the roles of T-030: `gradebook` and `integrity_review`. The name `integrity` with the login `integrity_svc` already belongs to the text worker `integrity-scorer`; do not reuse it.
4. Divide the tables:

   | Table | gradebook | integrity-review |
   |---|---|---|
   | `grade_revisions` | yes | no |
   | `risks`, `reviews` | no | yes |
   | `attempts` | own copy with ids, `score`, `max_score`, `submitted_at` | own copy with the columns the review page shows |
   | `audit_log` | rows of grade actions | rows of signal actions |
   | `rejected_events`, `outbox`, `processed_events` | own | own |

   No column, foreign key or view in one database names the other.
5. Topics: `gradebook` reads `lms.quizzes` only and writes `lms.grades`. `integrity-review` reads `lms.quizzes` and `ai.risk` and writes the new topic `lms.reviews`, key course id. `risk.reviewed` goes to `lms.reviews` and for 30 days also to `lms.grades`; write the end date into `events.md`. During this time `integrity-review` has a write right on `lms.grades`, and its removal is a dated line in `deploy/kafka/topics.yaml` and a follow-up card.
6. The teacher's free-text comment leaves the new `risk.reviewed`. It stays in the database of `integrity-review`. This is version 2 of the event; readers are `notifications`, `analytics` and the reference worker of #53. All three members review it.
7. The schemas fix `producer: grading`. Readers accept the old and the new producer names first, then the two services publish under `gradebook` and `integrity-review`.
8. HTTP: new areas `/api/gradebook/v1/attempts/{id}/grade` (PUT, GET, `/history`) and `/api/integrity-review/v1/risks` (list, detail, `/review`). The old paths under `/api/grading/v1` answer for one release from the right service and are then removed. Keep `If-Match`, `Idempotency-Key`, ETag and the answers 404 and 403 as they are. Update `web/src/lib/grading/api.ts`, and the OpenAPI files if T-031 is merged.
9. Networks in Compose: `gradebook` and `integrity-review` share no network except the ones of the gateway and of the stores, and no scorer container can open a connection to `gradebook`.
10. Move the data with one repeatable command: stop `grading`, wait for its empty outbox, copy both sides, compare counts and a hash per table, copy the committed offsets of the group `grading` to `gradebook-v1` and `integrity-review-v1`, start both.
11. Architecture test in CI: `gradebook` has no import, topic, table or configuration with the words risk, signal or integrity; `integrity-review` has none with grade except the closed list needed for the 30 days.
12. Move the pages `documentation/architecture/services/grading.md` to one page per service, and correct `documentation/security/threat-model.md`.

## Done when

- The login of `gradebook` cannot connect to the database `integrity_review`, and the other way round. Today one login `grading_svc` reads both kinds of tables.
- A test sends every kind of `risk.*` event and a confirmed and a dismissed review. The hash over all grade rows is the same before and after.
- Counts and hashes match after the move, and a second run changes nothing.
- An event published while the services were switched is handled exactly once by each side.
- `make m4 && make e2e` passes: signal, evidence, decision, unchanged grade.
- Publishing on `lms.grades` with the identity of a scorer, and calling a grade route from a scorer container, both fail.
- The web tests use the new addresses, and `services/grading` is gone from the repository and from Compose.

## Do not

- No ledger, passkey or second person here: T-042, T-043, T-044.
- No release of outcomes to students and no objections; that is T-120.
- No shared Go package with types of both sides.
- No combined API "signals and grades of a student".
