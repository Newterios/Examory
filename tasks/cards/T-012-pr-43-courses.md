# T-012 #43: courses service compiles on the new core and respects course status

Owner: Yerdaulet. Phase: 0. Depends on: T-008. Size: M. YouTrack: LMS-50.

## Goal

The service `courses` builds and runs on the merged core. It follows the status of a course, and one busy course does not slow down a quiz in another course.

## Read

- `services/courses/internal/adapters/postgres/store.go` (branch `E-08-courses`)
- `services/courses/internal/adapters/http/handler.go`
- `services/courses/internal/domain/course.go`
- `services/courses/integration/flow_test.go`
- `gateway/nginx.conf`
- `documentation/architecture/services/courses.md`
- `documentation/security/private/T-012.md` (local file, ask Aitbek when it is missing)

## Do

Pull request #43, branch `E-08-courses`, base `main`. Its green checks are from 23 November, before the last commits of #31, and prove nothing about the merge.

1. Build. First bring `origin/main` into the branch (`git merge origin/main`), then run `go mod tidy` in `services/courses`: it pins `golang.org/x/net` 0.62.0 and the build stops with "updates to go.mod needed". Set `golang:1.26.12-alpine3.24` in `services/courses/Dockerfile` and the same toolchain in `go.mod`. In `Makefile`, `docker-compose.yml`, `ci.yml` and `events.md` keep the blocks of both sides.
2. Status. The internal access answer includes the status of the course (part A of the private note). New answer of `GET /internal/v1/access`:
   - for `group_id`: `allowed` is true only when the group is enrolled and the course is `published`;
   - for `teacher_id`: `allowed` is true when the teacher is assigned, in every status, so old signals can still be reviewed;
   - in both cases also `member` (true or false) and `course_status`, which T-014 uses to assign a quiz in a draft course. An unknown course gives `allowed: false`, `member: false` and no status.
   Existing callers read only `allowed` and need no change.
3. Views. Record a view of a material without a lock on the course and without loading its whole content. Keep the check of group and published material. Two parallel completions still give one row. See part B of the private note.
4. Pool. Give the internal endpoints a small connection pool of their own in `services/courses/cmd/courses/main.go` and set `MaxConns` for both pools explicitly.
5. Key. `emit()` uses the course id as Kafka key for all events. `events.md` section 1 keys student actions by `actor.user_id`: use the student id for `material.viewed`, keep the course id for `course.created` and `course.updated`, and state both in `events.md`.
6. Lost content. `Prepare()` turns a missing `modules` into an empty list, and `PUT /v1/courses/{id}` deletes all materials with status 200. Answer 400 when `modules` is missing or null. An explicit `[]` still removes all modules. The stale revision check stays (409).
7. List. `GET /v1/courses` returns the full content, up to 512 KB per course and 100 courses. Select and return only `id`, `title`, `status`, `revision`. The content is only in `GET /v1/courses/{id}`. Tell Syrym, because T-016 builds the course page on it.
8. Limits. `view_duration_ms` has no upper bound: refuse more than 86,400,000 (24 hours) and use `non_negative_ms` of the envelope in `docs/03_architecture/schemas/material.viewed.v1.schema.json`. Add the limiter of the platform kit as in part B of the private note.
9. Gateway. `/api/courses/v1/` uses the zone `auth_api` together with login refresh. Add the zone `courses_api` with its own rate and a burst that fits a class behind one address, in the style of #69. The gateway passes only `/api/courses/v1/`; keep this, so `healthz` and `readyz` stay internal, and cover it in a test.
10. Text with a zero character ends in 500. Answer 400 for title, module title and content.
11. Documents: add courses to `services/README.md`; write in `docs/03_architecture/architecture.md` that internal access checks use REST with a shared token at present, while decision D4 says gRPC and ADR-008 plans Connect.
12. Contract review of `course.created`, `course.updated` and `material.viewed` by all three members, one review of the code, merge after the user's yes.

## Done when

- `go build ./... && go test -race ./...` passes in `services/courses` after `main` is merged in. The build fails today.
- Test for `/internal/v1/access` with enrolled group: published true, draft false, archived false; assigned teacher: true in all three.
- The tests of part B of the private note pass; write the measured time into the pull request.
- Test: `PUT` with only revision, title and status gives 400 and the modules are unchanged. Today they are deleted.
- Test: the list contains no `modules` key. Fails today.
- `docker compose exec gateway nginx -t` is fine, and a burst on `/api/courses/` does not cause 429 on `/api/auth/v1/auth/refresh`.
- `make integration` and `make m4` pass; `gh pr view 43 --json state` shows `MERGED`.

## Do not

- Do not move courses into the module `core`. T-033 does that.
- Do not add a course page, files or a history of revisions. See T-016, T-021 and T-055.
- Do not change quizzes or grading. They use the new answer in T-014.
- Do not raise the version of an event for the new key or limit; nothing has consumed these events in production.
