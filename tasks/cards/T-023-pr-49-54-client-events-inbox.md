# T-023 #49 and #54: client events and the student inbox are merged together

Owner: Yerdaulet. Phase: 0. Depends on: T-020, T-022. Size: L. YouTrack: LMS-72 (related: LMS-41).

## Goal

A whole class behind one address can send client events during a quiz, and each event carries its course. A student sees deadlines and "a grade is available" in the inbox. Nobody learns about a signal through it. Rejected events are kept, and one failed course check does not empty the inbox.

## Read

- `services/event-collector/internal/collector/collector.go`
- `services/notifications/internal/inbox/inbox.go`, `services/notifications/cmd/notifications/main.go`
- `services/platform/consumer/consumer.go`
- `gateway/nginx.conf`
- `documentation/security/exam-integrity.md`

## Do

#49 is branch `E-13-client-events`, #54 is `E-22-notifications`. First merge `origin/main` into both, #49 first. Shared conflicts: `Makefile`, `docker-compose.yml`, `gateway/nginx.conf`, `.env.example`, `scripts/dev-env.sh`, `deploy/postgres/init-databases.sh`, `events.md`. Keep both sides and all modules in `GO_MODULES`. Do not bring back MinIO variables.

1. Build: both modules pin `golang.org/x/net` v0.62.0 and stop with "updates to go.mod needed". Run `go mod tidy`, set Go 1.26.12 in both Dockerfiles.
2. Attempt lookup of the collector (`Authority.Lookup`). It calls the public `GET /v1/attempts/{id}` for each event. That loads all question texts, uses the student's own limit in quizzes, and all calls share one address: the per-address limit answers 429 and the event is lost.
   - Add `GET /internal/v1/attempts/{id}?student_id=` to quizzes: status, `deadline_at`, `server_time`, `course_id`, `group_id`. Service token `QUIZZES_INTERNAL_TOKEN`, constant-time comparison as in `services/courses`, no per-address limit. A foreign attempt gives 404.
   - The collector takes `student_id` only from the verified token.
   - The new internal route is not reachable through the gateway: forward only `/api/quizzes/v1/`, and do the same for `auth` and `grading`.
   - Write into the README why a lookup is used and not a signed ticket. The ticket is the target for more load.
3. `course_id`: before #50 the attempt view had none and the fake server in the test returned one. Replace the fake by the answer type of quizzes in a contract test and fail when `course_id` is empty.
4. nginx: own zones for the collector and for notifications. Both share `auth_api` with sign-in and refresh now. Start with 50 requests per second and burst 300 per address, plus the existing 60 events per minute and student in Redis.
5. Review outcomes in the inbox (`project` in `inbox.go`). Every `risk.reviewed` becomes a notice, also a dismissed one, so a student learns about a suspicion that was wrong. FR-27 speaks of released outcomes, and no release step exists. Remove the event type from the routes and `review` from the kinds. T-120 adds it together with an explicit release by the teacher.
6. Deadline notices use `deadline_at` after T-022, in the event, the table and the API. The branch still says `due_at`.
7. Rejected events: T-006 made the shared consumer retry temporary errors. Set the hook `Rejected` in `notifications/main.go` and store topic, partition, offset, event id, type, reason and value in a new table `rejected_events`, unique by topic, partition and offset. The producer check on `env.Producer` stays.
8. One failed course check (`List`). A course id that is not a UUID, or a slow `courses`, turns the whole page into 503. Leave out only the deadline notices that cannot be checked, add `"partial": true` to the page, and return the rest. A malformed course id counts as not allowed. Never show an unchecked deadline.
9. Filter before the database: the consumer opens a transaction for each `quiz.answered`. Look at the `event_type` header first and skip types the inbox does not use.
10. `docs/03_architecture/architecture.md` line 61 names MongoDB for notifications. Correct it to PostgreSQL if the owner agrees to change `docs/`.
11. CI: build and start both images. One client event goes through the gateway to `lms.exams`. One `grade.assigned` from a real grade appears in the inbox of the right student.
12. Contract: `client.*` schemas and `deadline_at` need three approvals.

## Done when

- 700 students send one event within a minute from one address, all get 202. Today the 601st lookup gets 429.
- The stored event has the course of the attempt. A quizzes answer without `course_id` gives 503 and no event.
- `GET /api/quizzes/internal/v1/attempts/x` through the gateway gives 404 from nginx, also with a valid service token.
- A burst on the collector route does not cause a 429 on `/api/auth/v1/auth/refresh`.
- A confirmed and a dismissed `risk.reviewed` create no notice. Today both do.
- With `courses` stopped, a student with one deadline and one grade notice gets 200 with the grade notice and `partial: true`.
- A malformed event leaves one row in `rejected_events`, also after redelivery.
- `make check`, `make integration` and the CI scenario pass, and both are merged after the owner's yes.

## Do not

- The web client does not send these events yet. Students must first see what is recorded (T-123).
- Client events are best effort and are never the only basis of a signal. The scorer does not read them.
- No text of the clipboard, no page titles, no addresses. Only a number of characters or a duration.
- No e-mail, push, Telegram or read state (T-100 and later).
