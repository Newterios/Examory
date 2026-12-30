# T-034 Assignments and notifications are modules of core

Owner: Yerdaulet. Phase: 1. Depends on: T-022, T-023, T-033. Size: M. YouTrack: LMS-83.

## Goal

Assignments and notifications run inside `core` with their data, and their containers are gone. No event is lost or shown twice, and file content still belongs to the service `files`.

## Read

- `documentation/architecture/migration.md` (step 2)
- `documentation/architecture/services/assignments.md`, `documentation/architecture/services/notifications.md`
- `services/assignments/internal/service/http.go`
- `services/notifications/internal/inbox/inbox.go`
- `services/notifications/cmd/notifications/main.go`

## Do

1. Start from the pattern of T-033: module registration, own schema and roles, shared outbox, architecture test.
2. Assignments belong to `academics` (ADR-010). Move the code to `services/core/internal/academics/assignments` with `git mv` and the tables `assignments` and `submissions` to schema `academics`. Notifications become the module `internal/notifications` with schema `notifications` and the tables `notifications` and `notification_owners`.
3. While moving, bring `services/assignments/internal/service` into the layout `domain`, `app`, `adapters` of the other services. Keep behaviour: submission time is taken when the request arrives (T-022), and `UNIQUE(assignment_id, user_id, request_key)` still makes a repeated submission give the same receipt.
4. Replace the HTTP call through `services/platform/courseaccess` by the in-process `CourseAccess` in both modules. The client package stays for quizzes and grading.
5. Calls to `files` stay outside a transaction: `GET /internal/v1/files/{id}` and `PUT /internal/v1/submissions/{id}/text` with `FILES_INTERNAL_TOKEN` until T-039. Give them a timeout and a test for a slow and a dead `files`.
6. Keep what other parts see:
   - paths `/api/assignments/v1/...` and `/api/notifications/v1/...`;
   - events `assignment.published` on `lms.courses` and `submission.created` on `lms.submissions` with `producer: assignments`. `inbox.go` compares topic and producer of each type and ignores the event when the name changes;
   - the consumer group `notifications-v1` with its topics.
7. Write `core import assignments` and `core import notifications` like the command of T-033: batches, counts, hashes, safe to repeat. Copy the rows of `processed_events` for the group `notifications-v1` too, otherwise a replay after the move could apply an event again.
8. Order of the switch, written as a runbook in `documentation/operations/runbooks.md`: stop the old container, wait until its outbox is empty, import, start the module in `core`, move the gateway route. The group keeps its offsets, so the module goes on where the old service stopped. One writer at any moment.
9. Give `core` the Kafka rights of both old services and remove their identities, if T-032 is merged. The exception "two writers on `lms.courses`" ends here; delete it from `deploy/kafka/topics.yaml`.
10. Remove both services from Compose, `Makefile`, CI, the init script and `.env.example`. Keep the old containers behind the profile `rollback` for one release.
11. Update the service pages: the two old ones become short notes that point to `core.md`.

## Done when

- All former unit, integration and contract tests of both services pass inside `core`. Today the containers `assignments` and `notifications` exist, so the check "Compose starts the M4 profile without them" fails.
- A test publishes an event before the switch and one after it. Both notices appear exactly once.
- A replay of the topics from the beginning into the moved group creates no second notice.
- A repeated submission with the same `Idempotency-Key`, sent once before and once after the import, gives the same receipt.
- Import counts and hashes match, and a second import changes nothing.
- With `files` stopped, reading assignments and notices works, a new submission gets a clear 503, and no database connection waits.
- The architecture test refuses an import from `notifications` into `academics` tables or packages.
- The scenario upload, submission, overlap signal, review of T-022 passes in CI.

## Do not

- No rubrics, group deadlines or defence flags; that is T-053 and T-054.
- No preferences, reminders, e-mail or Telegram; that is T-100, T-101 and T-105.
- Do not move file bytes or extracted text into `core`.
- Do not rename topics, groups or producers in this step.
