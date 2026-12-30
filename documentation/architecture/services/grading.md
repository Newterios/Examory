# grading: signals, reviews and grades

Read this when you work on risk review or on grades of quiz attempts.

| | |
|---|---|
| Status | in open pull request #31 (signals and review); course scope in #50; grades in #56; plagiarism signals in #57; not on main |
| Owner | Aitbek |
| Code | `services/grading`, gateway prefix `/api/grading` |
| Data | PostgreSQL database `grading`; rate counters in Redis |

A signal never changes a grade. Only the grade route, called by a teacher, writes one. The tests of #56 check that a review leaves the grade and the quiz result unchanged.

## Endpoints

| Method and path | Role | Result | From |
|---|---|---|---|
| GET `/v1/risks` | teacher, admin | signals without evidence; filters by status, course, quiz, and category from #57 | #31 |
| GET `/v1/risks/{riskId}` | teacher | evidence, explanation, attempt summary; every view is audited | #31 |
| POST `/v1/risks/{riskId}/review` | teacher | confirm or dismiss with a comment, once | #31 |
| PUT `/v1/attempts/{attemptId}/grade` | teacher of the course | publish or correct a grade | #56 |
| GET `/v1/attempts/{attemptId}/grade` | teacher; student, own | current grade | #56 |
| GET `/v1/attempts/{attemptId}/grade/history` | teacher | all revisions | #56 |

A review needs `If-Match` and `Idempotency-Key`. A grade needs `Idempotency-Key`.

## Tables

| Table | Content |
|---|---|
| `attempts` | summary of a finished attempt, copied from `quiz.submitted` |
| `risks` | the signal; content cannot change, status changes once |
| `reviews` | one decision per signal, append-only |
| `grade_revisions` (#56) | attempt, revision, grade, maximum, feedback, rubric scores, teacher; append-only |
| `audit_log` | who viewed evidence and who decided |
| `rejected_events` | events that could not be stored, with the reason |
| `processed_events`, `outbox` | from the [platform](platform.md) kit |

## Events

| Direction | Topic | Event |
|---|---|---|
| in | `lms.quizzes` | `quiz.submitted` |
| in | `ai.risk` | `risk.behavior_anomaly`; `risk.plagiarism` from #57 |
| out | `lms.grades` | `risk.reviewed`; `grade.assigned` from #56 |

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `GRADING_CONSUMER_GROUP` | `grading` | a new name reads the topics again from the start |
| `GRADING_RATE_LIMIT_PER_IP` | 600 per minute, 6000 in #69 | a campus shares one address |
| `COURSES_INTERNAL_URL`, `COURSES_INTERNAL_TOKEN` (#50) | none | course access |

## Known defects

- #31 is for development only. An installation for real teachers needs #50 too.
- Without #57 the service acknowledges `risk.plagiarism` and does not store it. The event is then marked as processed. Merge #57 before the text worker runs on real data.
- For a text signal the teacher sees ids and character positions only. No service lets the teacher read the text.
- With #50 the list reads all signals of the platform and asks `courses` about each pair of course and group.
- With #50 a teacher loses a signal when the group leaves the course.
- A signal with a new optional field is rejected, because the schema allows no unknown fields.
- The record of a rejected event goes to the same database as the data. While it is down the consumer waits and repeats, so nothing is lost and nothing moves.
- A second correction can overwrite the first without a warning: the grade route has no `If-Match`. The history keeps both.
- A student who changes group cannot read the grade of an old attempt.
- The processing state of an attempt (pending, not scorable, failed) is not shown to the teacher.
- `grade.assigned` has no student id, so analytics cannot connect it to a person.
- Security findings of the review are not listed here. They are in `documentation/security/private/` (local files, ask Aitbek).

## In the target (planned)

The service is split, because grades and signals must not share a database or a role.

| Part | Goes to |
|---|---|
| `grade_revisions`, grade routes | `gradebook`, a hash-chained ledger; publishing needs a passkey |
| `risks`, `reviews`, review routes | `integrity-review`, without a route to `gradebook` |

Both are described in [planned-services.md](planned-services.md). Why: [ADR-004](../decisions/ADR-004-grade-ledger.md). Rules: [invariants.md](../../security/invariants.md), [grade-ledger.md](../../security/grade-ledger.md).
