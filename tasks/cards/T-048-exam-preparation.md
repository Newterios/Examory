# T-048 Service exam prepares attempts and encrypted papers before the start

Owner: Aitbek. Phase: 1. Depends on: T-031, T-039. Size: L. YouTrack: LMS-97.

## Goal

Service `exam` grows out of `quizzes`. For a planned exam all attempts and papers exist before the start. The client downloads its encrypted paper early, and the key opens at the start by the server clock, so the first second does almost no work and nobody reads a question early. Requirements: FR-265, FR-266.

## Read

- `documentation/product/exams.md` (preparation)
- `documentation/architecture/decisions/ADR-021-exam-continuity.md`
- `documentation/architecture/migration.md` (step 7)
- `services/quizzes/internal/adapters/postgres/migrations/0001_init.sql`
- `services/quizzes/internal/app/service.go`
- `services/quizzes/internal/adapters/postgres/store.go`

## Do

1. Rename `services/quizzes` to `services/exam` with `git mv`, and the Compose service to `exam`. The database becomes `exam`; move it with the pattern of T-033 (counts, hashes, ids unchanged). Paths under `/api/quizzes/v1` and the event name `producer: quizzes` stay. Update `COLLECTOR_QUIZZES_URL`, the gateway, CI and the service page.
2. New routes stand under `/api/quizzes/v2` beside `v1`. `v1` works until its usage is zero. Describe `v2` in the OpenAPI file.
3. New status `prepared` before `in_progress`. Today `started_at` and `deadline_at` are NOT NULL and `attempts_guard` forbids a change of them. A new migration allows them to be empty only while `prepared` and to be set exactly once at opening. It also adds the final status `cancelled`. `attempts_one_active_idx` must cover `prepared` too.
4. Preparation: when a teacher plans an exam (group assignment with `opens_at` and the mark `prepared_start`), a River job creates one attempt per student some time before the start (setting, first value 60 minutes). It checks the course relation once, fixes the variant and the option order, writes `attempt_questions` in one batch statement (today `InsertAttempt` runs one statement per question), and may run twice without a second attempt.
5. Who is missing at preparation: a student who joins the group later is prepared on the first request. A student who left the group before the start gets the attempt set to `cancelled`, a running one stays. `max_attempts`, a still active older attempt and simulated attempts keep their present rules.
6. Paper: questions and options as the student sees them, with question ids, limits and `paper_version`. No `is_correct`, no points per option, no hint which variant others have. Encrypt with AES-256-GCM and a random key per attempt, attempt id and version as additional data. Store the key wrapped by a service key from the environment, never in a log, an event or the download answer.
7. `GET /v2/attempts/{id}/paper` gives the encrypted paper to its owner before the start. Prepared bytes are stored, so the download costs one read.
8. `POST /v2/attempts/{id}/open`: refused with 403 `not_started` and the seconds left before `opens_at` by the server clock. Then it sets `started_at` to now and `deadline_at` to the earlier of `started_at` plus limit and `closes_at`, as `NewAttempt` does today, writes `quiz.started`, and returns key, server time and time left. A second call returns the same. At most 5 SQL statements.
9. A question corrected after preparation gives a new `paper_version` with a new key for attempts that are not open. `open` with an old version answers 409 `paper_outdated` with the address of the new one.
10. Attempt token: given at preparation or first contact, signed by `exam` with its own key, `sub`, attempt id, audience `exam` and `event-collector`, valid until the end plus grace. It travels in an HttpOnly cookie limited to the exam path. It opens reading, saving and submitting this attempt and nothing else. It can be revoked in the exam database.
11. The running attempt depends on its pods, its database and a local key set only. No call to `core`, `identity`, OpenFGA, Valkey or Kafka on `paper`, `open`, save and submit. Rate limits fall back to memory. Readiness checks only the database.
12. A quiz without a planned start keeps the old way: attempt created at the click, same routes `v2` without early download.
13. Load script `tests/load/exam-start.js` (k6, arrival rate): 3,000 prepared attempts opened within 30 seconds from one address. This number and p99 at most 1 s for `open` are targets.

## Done when

- `open` one second before the start is refused, one second after it works, tested with the fake clock. Today `StartAttempt` creates everything at the click.
- A scan of the downloaded paper, all answers before the start, logs and events finds no question text, no key and no field `is_correct`, with marker strings in the questions.
- The key of one attempt does not open the paper of another.
- Running the preparation job twice, and killing it in the middle, gives exactly one attempt per student.
- `open` uses at most 5 statements, counted with `pg_stat_statements` in the test.
- With `core`, `identity`, Valkey and Kafka stopped one after another, prepared students open, save and submit. `quiz.started` arrives after Kafka is back, before `quiz.answered`.
- All old tests of `quizzes` pass on `v1`, and counts and hashes match after the data move.
- The load script ran once, and the result with hardware and commit is in `documentation/engineering/performance.md`, also when the target is missed.

## Do not

- No answer log and no extensions; that is T-049. No client; that is T-086.
- No single paper key for a whole exam.
- No client time in any decision.
- The content lock is T-096, question types and pools are T-087 and T-089.
