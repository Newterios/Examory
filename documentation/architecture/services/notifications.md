# notifications: student inbox

Read this when you work on messages about deadlines, grades or reviews.

| | |
|---|---|
| Status | in open pull request #54; grades need #56, deadlines need #59; not on main |
| Owner | Yerdaulet |
| Code | `services/notifications`, gateway prefix `/api/notifications` |
| Data | PostgreSQL database `notifications` |

It builds an inbox from Kafka events. It sends no e-mail, push or Telegram message and has no timed reminders.

## Endpoint

| Method and path | Role | Result |
|---|---|---|
| GET `/v1/notifications?limit=&cursor=` | student | own notices, newest first |

A notice has an id, kind (`deadline`, `grade`, `review`), course, target and time. A deadline adds `due_at` (T-023 renames it to `deadline_at`), a review adds the decision. Grades, comments and evidence are not stored. A page can be shorter than the limit and still have a next cursor.

## Events in

| Topic | Event | Effect |
|---|---|---|
| `lms.quizzes` | `quiz.started` | remembers which student owns the attempt |
| `lms.submissions` | `submission.created` | remembers which student owns the submission |
| `lms.courses` | `assignment.published` | one deadline notice for the group |
| `lms.grades` | `grade.assigned` | "a grade is available" for the owner |
| `lms.grades` | `risk.reviewed` | the decision for the owner |

The owner and the notice can arrive in any order. Until the owner is known, nobody sees the notice. The service publishes no events.

## Tables

| Table | Content |
|---|---|
| `notification_owners` | attempt or submission, course, student |
| `notifications` | event id, kind, course, group, target, times, decision |
| `processed_events` | from the [platform](platform.md) kit |

A deadline is stored once per group. When a student reads the inbox, the service asks `courses` whether the group is still enrolled.

## Configuration that matters

| Variable | Meaning |
|---|---|
| `NOTIFICATIONS_DATABASE_URL`, `NOTIFICATIONS_KAFKA_BROKERS`, `NOTIFICATIONS_JWKS_URL` | required connections |
| `COURSES_INTERNAL_URL`, `COURSES_INTERNAL_TOKEN` | course access |

The consumer group is `notifications-v1`.

## Known defects

- The module stops compiling after the newest #31 is merged, run `go mod tidy`.
- Every review decision reaches the student at once, including dismissed signals. The specification asks for a separate release step, which does not exist. The teacher is not told that the decision notifies the student.
- An event is dropped after 10 failed attempts and only a log line remains.
- One failed course check for a deadline makes the whole page answer 503, including notices that do not need `courses`.
- There is no "read" state and no settings.
- Teachers and administrators have no inbox.
- CI does not build the image.

## In the target (planned)

The service becomes the module `notifications` of `core`. It decides who gets a notice, when and through which channel.

| Part | Rule |
|---|---|
| Inbox | always written, cannot be switched off |
| Channels | web push, e-mail and Telegram, each can be switched off |
| Preferences | per kind and course: at once, daily, weekly, off; quiet hours |
| Text outside Examory | says that something changed and links to Examory; no grades, reasons or medical facts |
| Reminders | calculated from the effective deadline of each student, so an extension moves the reminder |
| Urgent changes | decided by the time left, for example a deadline tonight ignores the morning digest |
| Review outcome | sent only after the teacher releases it |

Telegram delivery belongs to the service `telegram`, see [planned-services.md](planned-services.md), [ADR-013](../decisions/ADR-013-telegram-doorbell.md) and [agents-and-bots.md](../../product/agents-and-bots.md).
