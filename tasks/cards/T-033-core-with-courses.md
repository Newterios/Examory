# T-033 One Go service core with strict module walls runs courses

Owner: Aitbek. Phase: 1. Depends on: T-012, T-014, T-030. Size: L. YouTrack: LMS-82.

## Goal

One Go service `core` runs its parts as modules with hard walls. Courses are the first module: the public paths, ids and answers stay as they are, and a module asks for course access by a call inside the process.

## Read

- `documentation/architecture/decisions/ADR-002-modular-core.md`
- `documentation/architecture/migration.md` (step 2)
- `documentation/architecture/services/courses.md`
- `services/courses/internal/adapters/postgres/store.go`
- `services/courses/internal/adapters/http/handler.go`
- `services/platform/courseaccess/client.go`

## Do

1. Create `services/core` with `cmd/core/main.go` and `internal/<module>`. A module registers itself through one small interface: name, migrations, HTTP routes, event consumers, jobs. `main.go` lists the modules and knows nothing else about them.
2. One database `core`. For each module a schema and three roles as in T-030: owner, migrator, runtime (`core_academics_rt`, later `core_people_rt` and so on). Each module opens its own small pool with its own role. A schema `platform` holds one `outbox` and one `processed_events`; modules get INSERT there, only the relay may update and delete.
3. Toolchain for internal calls: folder `proto/`, `buf` with lint and breaking check, generated Go code with `connect-go`. Look up the current versions; the research of 28 December 2026 used buf 1.76.0 and connect-go 2.2.0. CI fails when generated code is old or a change is breaking.
4. Define the first interface `CourseAccess` with one method that takes course, person, role and group and returns `allowed` and the status of the course. The rule of T-012 stays: draft and archived courses give a student no access. Provide it in process for modules and over HTTP/2 for other services. One contract test runs against both forms, also with injected delay, error and repeated call.
5. Move the code of `services/courses` with `git mv` into `internal/academics`, so history stays. It becomes schema `academics`. Tables `courses`, `course_members` and `material_completions` keep their names and ids.
6. Write `core import courses`: read the old database, write in batches, compare counts and a hash per table, print the result. A second run changes nothing. It refuses to run while the old service still accepts writes.
7. Keep outside behaviour: `/api/courses/v1/...` answers from `core:8080`, and `/internal/v1/access` and `/internal/v1/teacher-courses` stay for quizzes and grading until T-040. Keep `producer: courses` in the events. The schemas fix this name, and readers compare it.
8. Architecture test in CI: a package under `internal/<a>` must not import `internal/<b>` except its generated interface; SQL in a module must not name another schema. Add one deliberately wrong fixture for each rule, so the test is known to work.
9. Unit of work: provide the explicit interface of ADR-002 for the few changes that must be atomic across modules, with a list of allowed uses. The list is empty today.
10. Database walls: a test logs in as the runtime role of one module and reads a table of another. A dummy second module in the test is enough.
11. Replace the `courses` block in `docker-compose.yml`, `Makefile`, `deploy/postgres/init-databases.sh`, `gateway/nginx.conf` and CI. If T-032 is merged, `core` gets a Kafka identity with write right on `lms.courses`. Keep the old container behind a Compose profile `rollback` for one release.
12. Write `documentation/architecture/services/core.md`, update `services/README.md` and the rule file if a new convention appears.

## Done when

- The old handler, store and integration tests of `courses` pass on `services/core` with only import paths changed.
- `make m4 && make e2e` passes without the container `courses`. Today `services/core` does not exist, so this fails.
- A branch with a forbidden import, and one with SQL on a foreign schema, is red in CI.
- A role of module A gets "permission denied" on a table of module B.
- An access check inside `core` opens no socket: the test runs it with network calls disabled.
- The import of a filled `courses` database reports equal counts and hashes, a second run reports zero changes, and every id is the same.
- `quizzes` and `grading` work against `core` without a code change.
- The way back was tried once: the gateway sends `/api/courses/v1` to the old container again.

## Do not

- No new features of courses, versions or runs; that is T-051.
- Accounts and groups are T-037, assignments and notifications T-034.
- Do not turn the event bus into Protobuf.
- No module gets a role that can read all schemas, also not for reports.
