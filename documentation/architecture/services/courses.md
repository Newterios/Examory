# courses: content and membership of a course

Read this when you work on course pages, enrolment of groups, or the check "does this teacher or group belong to this course".

| | |
|---|---|
| Status | in open pull request #43; used by other services from #50 on; not on main |
| Owner | Yerdaulet |
| Code | `services/courses`, gateway prefix `/api/courses` |
| Data | PostgreSQL database `courses` |

It is the source of truth for membership. In the open pull requests `quizzes`, `grading`, `assignments` and `notifications` ask it over HTTP.

## Endpoints

| Method and path | Role | Result |
|---|---|---|
| GET `/v1/courses` | any signed-in user | courses the caller may see |
| GET `/v1/courses/{id}` | any signed-in user | course with ordered modules and materials; students see published parts of their group's courses |
| POST `/v1/courses` | teacher, admin | new draft; a teacher is assigned to it automatically |
| PUT `/v1/courses/{id}` | assigned teacher, admin | replace the whole course; a stale `revision` gets 409 |
| PUT, DELETE `/v1/courses/{id}/teachers/{userId}` | admin | assign or remove a teacher |
| PUT, DELETE `/v1/courses/{id}/groups/{groupId}` | admin | enrol or remove a group |
| POST `/v1/courses/{id}/materials/{materialId}/views` | student | record a view and completion |
| GET `/internal/v1/access` | service token | is this teacher or group a member of the course |
| GET `/internal/v1/teacher-courses` | service token | course ids of a teacher; not used by any service yet |

The gateway passes only `/v1`.

## Tables

| Table | Content |
|---|---|
| `courses` | title, status (`draft`, `published`, `archived`), revision, modules and materials as one JSON value |
| `course_members` | teacher or group of a course |
| `material_completions` | course, material, student; unique |
| `outbox` | from the [platform](platform.md) kit |

A material is a text or a link. There are no files, weeks, lessons, deadlines or rubrics.

## Events

Publishes on `lms.courses`, key is the course id: `course.created`, `course.updated`, `material.viewed`. Consumes nothing.

## Configuration that matters

| Variable | Meaning |
|---|---|
| `COURSES_DATABASE_URL`, `COURSES_KAFKA_BROKERS`, `COURSES_JWKS_URL` | required connections |
| `COURSES_INTERNAL_TOKEN` | shared token of the internal routes; callers need the same value |

## Known defects

- The module stops compiling after the newest #31 is merged: it pins older `golang.org/x/net` and `golang.org/x/crypto`. Run `go mod tidy`.
- A PUT without the field `modules` empties the course and answers 200. No earlier version is kept.
- Each material view loads the whole content of the course.
- The list returns the full content of every course, up to 512 KB each.
- `view_duration_ms` has no upper bound.
- Completion is stored, but no route returns it to a client.
- A teacher belongs to the whole course. The link between a teacher and a group is missing.
- Security findings of the review are not listed here. They are in `documentation/security/private/` (local files, ask Aitbek).

## In the target (planned)

The service becomes the module `academics` of `core`. One course then has a catalogue entry, a version with the approved syllabus, and a run in one calendar with groups, lessons and deadlines. A group override stores only what differs for that group. Changes go through change sets with preview and revert.

| Present | Target |
|---|---|
| one JSON value with modules | weeks, lessons, materials and assignments as rows |
| `revision` of the whole course | change sets, see [ADR-011](../decisions/ADR-011-change-sets.md) |
| `/internal/v1/access` with a shared token | OpenFGA relations, see [ADR-007](../decisions/ADR-007-authorization.md) |

The model is in [academic-model.md](../../product/academic-model.md), the steps in [migration.md](../migration.md), the module in [planned-services.md](planned-services.md).
