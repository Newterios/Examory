# T-051 Approved course versions, runs, groups and enrolments have one structured model

Owner: Aitbek. Phase: 2. Depends on: T-037, T-050. Size: L. YouTrack: LMS-101.

## Goal

A course has versions with a structured syllabus and a recorded approval. A run is one version taught in one calendar, with groups, subgroups and dated enrolments, and a closed run is never recalculated.

## Read

- `documentation/product/academic-model.md`
- `documentation/architecture/services/courses.md`
- `documentation/product/university-today.md`
- `documentation/architecture/migration.md`, step 6
- `documentation/architecture/decisions/ADR-010-academic-core.md`

## Do

1. Work in `services/core/internal/academics`. Requirements: FR-75 to FR-83 and FR-104 in `documentation/product/requirements/academic.md`. Persons, roles, units and groups stay in module `people`; keep only their ids here.
2. Add tables in schema `academics`:
   - `course`: code, title, credits, owning unit.
   - `course_version`: version, `syllabus jsonb`, SHA-256, state `draft`, `submitted`, `approved` or `retired`, approver, time.
   - `course_run`: version, calendar, kind `regular`, `retake` or `summer`, state `draft`, `published`, `teaching`, `exam`, `closed` or `archived`, `revision`.
   - `study_group`, `subgroup_set`, `subgroup`, `run_staff` (course owner or teacher of a group, with dates).
   - `enrolment`: run, student, kind, `retake_of`, state `active`, `withdrawn` or `completed`.
   - `enrolment_group`: enrolment, group, date range, `PRIMARY KEY (enrolment_id, valid WITHOUT OVERLAPS)`. The group must belong to the same run.
3. Write a JSON Schema for the syllabus: learning outcomes, weeks with topics and hours, literature, policies, attendance rule, consultation times, grading scheme and default assignments (the last two are filled by T-053). Unknown fields are errors.
4. Keep materials as rows with week, order, kind, content or file id, `visible_from`, and the expected minutes if the teacher knows them (T-112 shows them). A material before its release time is absent from every student answer: list, direct read, and the interface that search and MCP will use.
5. Languages: the course title and the approved syllabus need Kazakh, Russian and English. Any other text needs one language with its code. Return the list of missing translations.
6. Approval: `submit`, `approve`, `return`. The author cannot approve. A programme head can name a deputy with an end date, and the deputy approves only until that date.
7. Guard version and run states with a small Go function and a trigger on INSERT and UPDATE. The prototype review found that a trigger on UPDATE alone lets a row be inserted as approved, and that a version could go back to `draft`. Test both.
8. After `closed` nothing recalculates the run: a trigger refuses changes of enrolment, group, version and calendar reference, and the module interface returns `run_closed` to other modules.
9. `POST /runs/{id}/copy` creates a draft run in another calendar. Release times move by teaching week and weekday. The answer lists every date that falls on a day without teaching. T-053 adds assignments to the same copy.
10. Publish check, as one function with a list of findings: missing or placeholder date, date outside the term, unapproved version. T-053 and T-060 add their checks to it. The error names the object.
11. Move the present data (`courses`, `course_members`, `material_completions`) with one idempotent command. One course becomes course, version 1 and one run; modules become weeks in the same order. Ids of courses and materials stay. The routes of `/api/courses/v1` keep answering with the same fields.
12. A transfer in `people` calls an interface of `academics`: it closes one date range and opens the next. Publish run and membership changes through the outbox, with a snapshot endpoint for consumers.
13. News (FR-104):
   - table `news`: audience (one school, run or group), author, role, title, text, language, publish time, optional end, state `draft`, `published` or `withdrawn`;
   - endpoints under `/api/academics/v1/news`: list for the caller, create, edit, withdraw, with `If-Match` on changes;
   - a teacher writes for own runs and groups, an officer of the dean's office for the own school;
   - a River job publishes `news.published` on `lms.schedule` through the outbox when the publish time comes, and `news.withdrawn` is sent when the author takes it back. The events carry ids, audience and times, never title or text.

## Done when

- Creating a version, submitting it, approving it by a second person and creating a run from it works through the API. It fails today, because a course is one row with a JSON column `modules`.
- SQL tests refuse: a student in two groups of a run on one day, a group of another run, an edit of an approved version, an INSERT of an approved version, any change in a closed run.
- The author's own approval answers 403, and so does a deputy one day after the end date.
- One second before `visible_from` a student gets 404 for the material and does not see it in the list; one second after it appears.
- After a transfer on day D, a query for the day before D gives the old group and for D the new one.
- Running the data move twice gives the same row counts, and the integration tests of the old course routes still pass.
- A copied run names every date that needs a decision.
- News for one group is absent from every answer to a student of another group. News before its publish time, after its end or after its withdrawal is absent from every student answer.

## Do not

- No lessons (T-052), no assignments, rubrics or weights (T-053), no syllabus editor and no PDF (T-076).
- Do not store names or e-mail in `academics`, and do not read tables of `people`.
- Do not remove the old course routes in this task.
