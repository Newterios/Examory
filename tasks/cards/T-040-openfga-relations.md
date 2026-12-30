# T-040 Access follows course, group, office and delegation relations

Owner: Aitbek. Phase: 1. Depends on: T-035, T-037. Size: L. YouTrack: LMS-89.

## Goal

One tested model of relations answers who may read or change what: course lead, teacher of a group, assistant, student, dean's office, programme head, registrar, and a client that acts for a person. A teacher who is removed loses access quickly, and a service that cannot ask refuses to write.

## Read

- `documentation/architecture/decisions/ADR-007-authorization.md`
- `documentation/security/access.md` (roles and capabilities, path of a request)
- `services/platform/courseaccess/client.go`
- `services/grading/internal/app/scope.go`
- `services/quizzes/internal/app/scope.go`

## Do

1. Add OpenFGA to Compose, version 1.23.1 or newer, pinned by digest, database `openfga` in the identity group with the roles of T-030. Versions before 1.23.0 could give a wrong answer after a timeout (CVE-2026-137181). No route in the gateway.
2. Model in `deploy/openfga/model.fga` with types `person`, `school`, `course`, `group`, `client_grant`. Relations at least: `course#lead`, `course#teacher`, `course#programme_head`, `group#teacher`, `group#assistant`, `group#student`, `school#dean_office`, `school#registrar`. Course runs, lessons and assignments join in phase 2; leave the names free for them.
3. Derived rights as in the table of `access.md`, for example: `can_edit_course` for the lead, `can_edit_group_overlay` for the teacher of that group, `can_review_signal` for a teacher of the course and group, `can_read_grades` for the teacher of the group and the student for the own ones. The administrator role gives none of these.
4. A client that acts for a person can only have less than the person: a check is the person's right and the grant of the client together. Two checks in code are fine; one missing check is a refusal.
5. Model tests in `deploy/openfga/tests/*.fga.yaml`, run in CI with the `fga` tool. For each derived right one allowed and at least two refused cases: another course, another group of the same course, an ended role, an administrator.
6. Writing relations: only module `people` of `core` writes them, from its own rows, with a River job per change started in the same transaction. The job may run twice without effect. No other service has a write key for OpenFGA.
7. `core` also publishes `membership.changed` and `role.changed` (T-037) for services that keep a copy, and offers `GET /internal/v1/relations/snapshot` with a revision.
8. A nightly job compares all relations with the rows of `people`, reports each difference as a metric and an audit row, and repairs it. A manual run is one command.
9. Package `services/platform/relations`: `Check(ctx, person, relation, object)` and `ListObjects`. Ordinary reads may use an answer up to 60 seconds old. Grade, evidence and role changes ask with `HIGHER_CONSISTENCY`. Timeout, error and an unknown object mean no. A write is refused with 503 and `Retry-After`, never let through. Log the cause, so that a wrong password is not reported as "unavailable" only.
10. Replace `courseaccess` in `quizzes`, `gradebook` and `integrity-review`. Rules from T-014 stay: no call inside a transaction, a list asks once for the teacher's courses and groups and filters in SQL, a student keeps the own attempt after a change of group, a teacher of the recorded course still sees an old signal after the group left the course.
11. Teacher of one group: course lead and group teacher become different rights in lists, details and decisions.
12. An attempt that is running never asks OpenFGA. Ownership of the attempt is a local check.
13. Remove `/internal/v1/access` and `/internal/v1/teacher-courses` when the last caller is gone, and delete the package `courseaccess`.
14. Target from the research: a check p99 at most 10 ms, with higher consistency 30 ms. Measure it in the integration test environment and write the value with hardware into `documentation/engineering/performance.md`.

## Done when

- Two teachers of two groups in one course: each opens evidence and grades only of the own group and gets 404 for the other. Today both see both groups.
- The course lead edits the course, the group teacher gets 403 for the same request.
- A role that ended is refused on a write at once and on a read after at most 60 seconds, measured by the test.
- With OpenFGA stopped: writes in `gradebook` and `integrity-review` answer 503, nothing is written, and saving a quiz answer works.
- A relation that was deleted by hand in OpenFGA is found and restored by the comparison job.
- An error, a timeout and an answer for an unknown object are all a refusal, each with its own test.
- A list of 20,000 signals of other courses adds no request per row for a teacher without signals.
- CI is red when a model test is removed for a derived right.

## Do not

- No Cedar policy here; hard denials are T-041.
- No permission stored in Keycloak.
- Do not give delegated clients a right that the person does not have.
- No relation that holds a reason, a health fact or a signal.
