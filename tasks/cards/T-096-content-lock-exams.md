# T-096 AI clients cannot read course content of a student during an open quiz

Owner: Aitbek. Phase: 4. Depends on: T-039, T-049. Size: M. YouTrack: LMS-148.

## Goal

From the start to the end of a student's own attempt the services refuse the content of that course to this student's AI client, console tool and bot. The same holds for a whole group during a session that the teacher marked as supervised. A quiz that stays open for a week does not close the course for a week. Requirements: FR-274, FR-275.

## Read

- `documentation/product/exams.md` (section "Content lock")
- `documentation/security/invariants.md` (INV-17)
- `documentation/architecture/decisions/ADR-012-delegated-access.md`
- `documentation/architecture/events-and-apis.md`
- `docs/03_architecture/events.md`

## Do

1. In service `exam` add table `content_locks`: id, course_id, either user_id or group_id, starts_at, ends_at, source (`attempt` or `supervised`), closed_at. A lock is always derived by the service and never typed in as a row.
2. Attempt lock: written in the same transaction as the start of the attempt, from `started_at` to `deadline_at`. It ends earlier when the attempt is submitted and moves when an extension of T-049 changes the deadline. Do not derive it from `opens_at` and `closes_at` of the quiz: that window may be up to 366 days long.
3. Supervised lock: a teacher of the course marks a quiz session, or creates a session for a paper or oral exam, with group, start and end. At most 4 hours. Web client only, with an audit record. For a quiz this sets the flag `supervised` of T-049.
4. A supervised lock begins 5 minutes before the start, which is the longest life of a file link. For an attempt lock a link issued just before the start may live up to 5 minutes more. Write this limit into `exams.md`.
5. Publish `content.lock_changed` on `lms.exams` through the outbox, with ids and times only, and add schema and text to the contract. Send a heartbeat record every 10 seconds, and offer a snapshot endpoint for a service that starts empty.
6. `core` and `files` keep a local copy with its age. One function in `services/platform`, for example `contentlock.Check(ctx, principal, courseID)`, answers `open`, `closed until` or `unknown`. A copy older than 30 seconds counts as `unknown` (design value).
7. Call it in the services for: materials, assignment text, search results, file links and uploads by an agent. The MCP server may check too, but the services decide.
8. Rules by client: MCP, CLI, bot and Mini App are refused on `closed` and on `unknown`. The web is refused only on `closed`, so an outage of the lock source does not close all courses.
9. These stay open for every client: deadlines, own timetable, state of an excuse, handing in work on the web and defence sign-up.
10. Search hides hits of the locked course and still returns hits of other courses. A signed cursor from before the lock is checked again.
11. The refusal is 423 with code `content_closed`, the course id and the end time. The text is "closed during a quiz or exam". It never speaks of suspicion.
12. The API returns the lock times together with a quiz session, and the teacher sees them on the course page before publishing: who is closed, from when, until when.
13. Export the check for the course tutor of T-152, which must use the same function.

## Done when

- A test with a fake clock reads a material with an MCP token 1 second before the start (200), 1 second after the start (423), 1 second before the end (423) and 1 second after the end (200). Today there is no lock, so the second and third call would succeed.
- A quiz open for 7 days with a limit of 60 minutes closes nothing for a student without an attempt.
- Direct calls to `core` and `files` with MCP, CLI and bot tokens are refused in the same way as calls through the MCP server.
- With `exam` stopped for more than 30 seconds, an MCP token gets `content_closed` and a web session of a student without a known attempt reads the page.
- Deadlines, timetable and defence sign-up answer during the lock for all clients.
- A second student of the same group without an attempt is not locked. During a supervised session of the group both are.
- A late finish, an extension and an early submit move the end of the lock within 1 second (target, measured in the integration test).
- A supervised session longer than 4 hours gives 422.

## Do not

- Do not lock by the whole quiz window or by a guess about cheating.
- Do not make saving of answers depend on the lock, on Kafka or on `core`.
- Do not record a refused read as a risk signal.
- Do not promise that the lock removes text an assistant read earlier or stops an assistant that drives the student's browser.
