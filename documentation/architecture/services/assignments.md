# assignments: tasks and submission receipts

Read this when you work on publishing a task, handing in work, deadlines or attempts.

| | |
|---|---|
| Status | in open pull request #59, built on #58; not on main |
| Owner | Yerdaulet |
| Code | `services/assignments`, gateway prefix `/api/assignments` |
| Data | PostgreSQL database `assignments` |

## Endpoints

| Method and path | Role | Result |
|---|---|---|
| POST `/v1/assignments` | teacher of the course | publish a task for one course and one group |
| GET `/v1/assignments` | teacher, student | tasks in the caller's scope |
| GET `/v1/assignments/{id}` | teacher, student | one task |
| POST `/v1/assignments/{id}/submissions` | student | hand in 1 to 4 completed file ids; `Idempotency-Key` required |
| GET `/v1/assignments/{id}/submissions` | teacher; student, own | receipts |

A task cannot be changed or removed after it is published. There is no draft, rubric or grade here.

## Rules in the code

- Limits per task: 1 to 100 attempts, up to 2 MiB in total, 1 to 8 accepted file types, kind `text`, `code` or `file`.
- Late work is accepted and marked `late` by the server clock.
- Attempts of one student in one task are counted under a lock, so parallel requests cannot pass the limit.
- The same key with the same request returns the first receipt. The same key with another request gets 409.
- The texts of the files are joined in the order of the request and stored through `files` as `extracted.txt`.
- If `courses` or `files` is unavailable, handing in fails and the client can repeat it.

## Tables

| Table | Content |
|---|---|
| `assignments` | teacher, course, group, title, instructions, deadline, limits, kind, language |
| `submissions` | student, attempt number, time, late flag, request key and hash, files with digests, reference to the text |
| `outbox` | from the [platform](platform.md) kit |

## Events

| Topic | Event | Key |
|---|---|---|
| `lms.courses` | `assignment.published` | course id |
| `lms.submissions` | `submission.created` | student id |

Consumes nothing.

## Configuration that matters

| Variable | Meaning |
|---|---|
| `ASSIGNMENTS_DATABASE_URL`, `ASSIGNMENTS_KAFKA_BROKERS`, `ASSIGNMENTS_JWKS_URL` | required connections |
| `FILES_INTERNAL_URL`, `FILES_INTERNAL_TOKEN` | reading files, storing the text |
| `COURSES_INTERNAL_URL`, `COURSES_INTERNAL_TOKEN` | course access |

## Known defects

- The submission time is taken after waiting for the lock and for `files`, not when the request arrives. Work sent on time can be marked late.
- A database transaction stays open during up to five calls to `files`, each with a timeout of 8 s. The pool has 10 connections.
- A teacher sees receipts and digests, but no route lets the teacher read the work.
- A student who changes group loses access to old receipts.
- The teacher list reads the tasks of all teachers and asks `courses` about each new pair of course and group.
- `assignment.published` still says `due_at`. The common name is `deadline_at`, as in the API, `submission.created` and analytics; T-022 renames it.
- `submission.created` contains the file name chosen by the student. T-022 removes it from the event.
- #59 conflicts with #71 in `.github/workflows/ci.yml` and `scripts/dev-env.sh`. Keep the Garage side of #71 and add `ASSIGNMENTS_DB_PASSWORD`.
- Twelve groups need twelve separate tasks, because one row serves one group.

## In the target (planned)

Tasks, rubrics, deadlines and receipts move to the module `academics` of `core`.

- One task serves the whole course; a group override changes a date or a room and never the points.
- A deadline is a rule such as "the practice of week 3". The system turns it into a time for each group.
- Every task shows its criteria, whether a defence is needed, and the points for the defence.
- A receipt is accepted at once with the server time of the request. Lateness is calculated from the stored effective deadline and calculated again after an excuse.

See [assignments.md](../../product/assignments.md), [academic-model.md](../../product/academic-model.md) and [ADR-010](../decisions/ADR-010-academic-core.md). Code tasks go to `coderun`, see [live-coding.md](../../product/live-coding.md).
