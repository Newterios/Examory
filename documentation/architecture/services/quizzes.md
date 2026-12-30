# quizzes: quizzes and timed attempts

Read this when you work on quiz authoring, attempts, answers, timing or the quiz events.

| | |
|---|---|
| Status | in open pull request #31; course access in #50; behaviour during a `courses` outage in #70; not on main |
| Owner | Aitbek |
| Code | `services/quizzes`, gateway prefix `/api/quizzes` |
| Data | PostgreSQL database `quizzes`; rate counters in Redis |

## Endpoints

| Method and path | Role | Result |
|---|---|---|
| POST `/v1/quizzes` | teacher, admin | create a draft |
| GET `/v1/quizzes` | teacher: own; admin: all; student: assigned to their group | list |
| GET `/v1/quizzes/{quizId}` | owner, admin, assigned student | author view with the key, or student view without questions |
| PUT `/v1/quizzes/{quizId}` | owner, admin | replace a draft |
| POST `/v1/quizzes/{quizId}/publish` | owner, admin | publish; the quiz can no longer change |
| PUT `/v1/quizzes/{quizId}/assignments/{groupId}` | owner, admin | open the quiz to a group for a time window |
| GET `/v1/quizzes/{quizId}/assignments` | owner, admin | assigned groups |
| GET `/v1/quizzes/{quizId}/attempts` | owner, admin | attempts with raw score |
| POST `/v1/quizzes/{quizId}/attempts` | student | start an attempt |
| GET `/v1/attempts/{attemptId}` | student, own | questions, saved answers, remaining time |
| POST `/v1/attempts/{attemptId}/questions/{questionId}/shown` | student, own | first display time |
| PUT `/v1/attempts/{attemptId}/answers/{questionId}` | student, own | save an answer |
| POST `/v1/attempts/{attemptId}/submit` | student, own | finish once; `Idempotency-Key` required |

An object of another person answers 404.

## Rules in the code

- The server clock decides. Deadline = start plus time limit, but not later than the closing time of the window. Answers are accepted for 2 more seconds.
- A background job finishes expired attempts every 5 s.
- An attempt goes from `in_progress` to `submitted` or `timed_out`, once. Database triggers protect finished attempts and published quizzes.
- A question gives all its points or none. One variant per quiz is created.
- The time to answer counts from `shown`. An answer to a question that was not shown gets 409.

## Tables

| Tables | Content |
|---|---|
| `quizzes`, `variants`, `questions`, `question_options`, `variant_questions` | content and key |
| `quiz_assignments` | group and time window |
| `attempts`, `attempt_questions` | state, deadline, order, first display |
| `answers`, `answer_log` | current answer; every saved change, append-only |
| `attempt_finalizations` | one row per finished attempt with the idempotency key |
| `outbox` | from the [platform](platform.md) kit |

## Events

Publishes on `lms.quizzes`, key is the student id: `quiz.started`, `quiz.answered`, `quiz.submitted`. Consumes nothing. In #50 it asks `courses` over HTTP about teacher and group.

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `QUIZZES_ANSWER_GRACE` | 2 s | time for answers in flight after the deadline |
| `QUIZZES_SWEEP_INTERVAL` | 5 s | how often expired attempts are finished |
| `QUIZZES_RATE_LIMIT_PER_IP` | 600 per minute, 6000 in #69 | a campus shares one address |
| `QUIZZES_RATE_LIMIT_PER_SUBJECT` | 300 per minute | per signed-in person |
| `QUIZZES_SIM_CLOCK` | disabled | research replay with simulated time, never in production |
| `COURSES_INTERNAL_URL`, `COURSES_INTERNAL_TOKEN` (#50) | none | course access |

## Known defects

- Every different answer after the first counts as a change. A client that saves on each click creates false changes for the anomaly model.
- With #50, calls to `courses` run inside open database transactions. #70 removes this for a running attempt; the student quiz page, update, assign and list of assignments still do it.
- While `courses` is down, the route that shows a student the running attempt answers 503, so a page reload loses the way back.
- With #50, one quiz with a course id that is not a UUID turns the whole list into 503.
- An open attempt is bound to the current group in the token: a student who is moved loses access to it.
- A teacher is checked against the course, not against the groups they teach in it.
- There is no question bank shared between quizzes.

## In the target (planned)

The service becomes `exam`. Attempts are prepared before the start, the encrypted paper is downloaded early and its key is released at the start. Answers wait on the device during a network failure and are sent in numbered batches. Saving an answer needs only its own database. New item types, pools and extra time per student follow. See [exams.md](../../product/exams.md), [ADR-021](../decisions/ADR-021-exam-continuity.md) and [exam-integrity.md](../../security/exam-integrity.md).
