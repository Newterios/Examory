# T-049 The server accepts a repeatable log of answers from an unreliable client

Owner: Aitbek. Phase: 1. Depends on: T-048. Size: L. YouTrack: LMS-98.

## Goal

The server accepts answers as a numbered log that a client may send again, late, in parts or from a second computer, and nothing that it confirmed is lost. Late answers are kept apart for a decision. After a failure a named person can give a room or a student more time. Requirements: FR-268 to FR-271, FR-273, FR-281.

## Read

- `documentation/product/exams.md` (client that survives a lost connection, fairness)
- `documentation/security/exam-integrity.md`
- `documentation/security/invariants.md` (INV-14, INV-15)
- `docs/03_architecture/events.md` (section 3, `quiz.answered` and `quiz.submitted`)
- `services/quizzes/internal/domain/attempt.go`
- `services/quizzes/internal/adapters/postgres/migrations/0001_init.sql`

## Do

1. Work in service `exam` from T-048, routes `/api/quizzes/v2`.
2. Writer lease: `POST /attempts/{id}/lease` gives a device a lease with a growing number (`epoch`). A new lease ends the older one after the student confirms the takeover. A quiz has the flag `supervised`, which T-096 also uses. With this flag a lease for another device also needs the confirmation of the invigilator or a teacher of the course (FR-269, button in T-123). A reload or a second tab on the same device does not. The old device becomes read-only and may still deliver its unsent entries. A lease is no lock against the owner: a dead laptop never blocks the student.
3. `POST /attempts/{id}/ops` takes a batch of at most 100 operations: `op_id`, `epoch`, `seq`, kind (`shown`, `answer`, `clear`, `flag`), question id, value, client time, `delivery_mode`. Table `answer_ops`, append-only, unique on attempt, epoch and seq.
4. Rules for each operation:
   - same key and same content: accepted again without effect;
   - same key and other content: refused with `op_conflict`, never reported as saved;
   - a gap in `seq`: accepted, and the answer names the missing numbers;
   - order is epoch, then seq. An old device cannot overwrite an answer of the newer epoch; its entry is kept and marked;
   - an unknown question or a wrong value: `refused` with a code.
   Each operation ends as `accepted`, `late` or `refused`.
5. The answer is a receipt: server time, last number without a gap per epoch, result per operation, time left, `paper_version`. It is sent only after the commit.
6. The current answer in `answers` follows from the log. `clear` removes it. Property: replaying the log from zero gives the same state.
7. Late: after `deadline_at` plus `QUIZZES_ANSWER_GRACE` (2 s today) an operation goes to `late_ops` with client time and server time. It never counts by itself. The teacher sees the last receipt before the gap, the length of the gap and one decision for a whole group in a confirmed failure. An accepted late answer creates a new score version as a proposal; the grade changes only through `gradebook`.
8. Submit with `expected_last_seq` per epoch: 409 `ops_missing` with the numbers when something is absent. A second step `accept_missing: true` submits without them and records which questions. Otherwise a student whose first laptop died could never submit. Keep `Idempotency-Key` and one finalization per attempt.
9. More time: table `attempt_extensions` with attempt or group or room label, minutes, reason code (`network`, `power`, `platform`, `accommodation`, `order`), who, when. `deadline_at` stays as written, because `attempts_guard` protects it; the effective deadline is that value plus extensions, in one function used by save, submit, sweeper and `open`. This table extends open attempts only; the personal rule of step 16 applies from the opening. Web only, teacher of the course or an appointed invigilator, with an audit row. The teacher sees the minutes, never a health reason.
10. If the service could not write for more than a few seconds, it records an incident with start and end and proposes an extension to the invigilator. A person confirms.
11. The timer of the client gets the change with the next receipt; a push channel comes later.
12. Events: attempts of `v2` publish `quiz.answered` and `quiz.submitted` version 2 (T-031) with `delivery_mode`. `buffered` means the entry reached the server more than 10 seconds after its client time or in a batch after a gap (design value). Every `quiz.answered` still precedes `quiz.submitted`. Keep server time as `occurred_at` and do not calculate `time_since_shown_ms` from two operations of one batch.
13. In `ml/service` an attempt with buffered answers gets the state "not assessed" from T-025 until T-116 can leave out single intervals. `ml/anomaly/` stays frozen.
14. The path uses only the attempt token, the exam database and the local key set. Add this to the tests that stop other services.
15. Move `v1` saving onto the same log inside the service, one operation per request with an epoch of its own, so there is one store of answers.
16. Personal extra time (FR-270):
   - table `time_accommodation`: person, course or empty for all courses, percent or minutes, valid from and to, who set it. There is no field for a reason;
   - an officer of the dean's office sets it for all courses, a teacher for the own course only. Web only, with an audit row;
   - `open` of T-048 and the function for the effective deadline apply it to every attempt of the person. The attempt ends at the earlier of start plus limit and `closes_at`, and the extra time is added after that, so it also counts past `closes_at`;
   - if two rules fit, or T-054 sends more time from an accommodation for the same quiz, the larger value counts. They are never added up;
   - the teacher sees the minutes only. The event of the attempt marks the extra time, so that a detector can leave it out (FR-281).

## Done when

- A property test sends 10,000 random schedules of loss, repetition, reordering, two devices and takeover. The final state always equals the simple model, and no confirmed answer is missing. Today a repeated or reordered save overwrites by arrival time.
- Two devices with the same `seq` and different answers lose nothing: both entries are stored and the newer epoch counts.
- Kill the process between commit and answer: the client sends again and gets the same receipt.
- An operation after the deadline never changes the score, with a client clock 31 minutes ahead and 10 minutes behind.
- An extension of 10 minutes for a group moves the end for all its open attempts, the sweeper respects it, a student without the right gets 403, and a finished attempt is not opened again.
- 30 attempts that were offline for 5 minutes and reconnect together create 0 new signals.
- With `core`, `identity`, Valkey, Kafka and OpenFGA stopped one by one, saving and submitting work.
- Saving at 150 operations per second with a peak of 450 is measured. Targets: p95 at most 200 ms, p99 at most 500 ms; the result is recorded with hardware.
- A student with 25 % extra time gets it in two different quizzes without an action by the teacher, also in a quiz that closes before the longer time is over. No answer, event or log contains a reason.
- In a supervised quiz a second device cannot write before a member of staff confirms it. In an ordinary quiz the student confirms alone, and a reload needs no confirmation in both.

## Do not

- No hash chain over the client log. The student owns the browser, so it proves nothing, and honest crashes would look like cheating.
- A gap, a late answer or a change of computer is never a risk signal.
- No automatic acceptance of late answers.
- The exam client is T-086, the content lock T-096.
