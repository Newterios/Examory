# T-037 Module people holds accounts, roles with scope and groups, the old auth is retired

Owner: Aitbek. Phase: 1. Depends on: T-033, T-036, T-038, T-039, T-158. Size: L. YouTrack: LMS-88.

## Goal

One person can hold several roles, each with a place and dates, and belong to several groups, so a teacher can also be an administrator. Module `people` of `core` owns these facts, every change shows who made it and when, and the old service `auth` is switched off. Requirements: FR-59 to FR-61.

## Read

- `documentation/architecture/migration.md` (step 3)
- `documentation/security/access.md` (roles and capabilities)
- `documentation/product/academic-model.md`
- `services/auth/internal/adapters/postgres/migrations/0001_init.sql`
- `services/auth/internal/app/admin.go`
- `services/platform/authn/principal.go`

## Do

1. Schema `people` in database `core`:
   - `person`: id, display name, e-mail, status, `student_ref` (random id for the grade ledger);
   - `role_assignment`: person, role, scope kind (`school`, `course`, `group`), scope id, valid from and to, who gave it, who confirmed it;
   - `study_group` and `membership`: person, group, valid from and to, who and when. Several groups per person. The same person and group never overlap in time (PostgreSQL 18 range key).
   Roles: student, assistant, teacher, programme_head, dean_office, registrar, admin. `system` stays for the simulator only.
2. Move the data with a repeatable command: `users`, `groups`, `group_members` with ids unchanged. `users.role` becomes one assignment for the whole school, a teacher's courses from `course_members` become assignments with scope course. Copy `audit_log` as an archive table. Compare counts and hashes.
3. Rules that the database or the use case holds: nobody gives rights to themselves; a staff role needs a second person who confirms it (INV-27); the last active administrator cannot be removed, also in two parallel requests (keep the lock and the test of T-006); a membership ends and is never deleted.
4. API under `/api/people/v1`: persons, role assignments, groups, memberships, `GET /me` with all current roles and groups. Web only, fresh sign-in for role changes, `If-Match` on edits, cursor on lists. A name is returned only to somebody who may see the person. Write the OpenAPI file.
5. Membership of teachers and groups in a course moves from `course_members` to `people` with who and when. Every change of access gets an audit row. `CourseAccess` of T-033 reads the new place.
6. Every service stops reading `role` and `group_id` from the token as the truth. `authn.Principal` gets the person, client and scopes; roles and groups come from `people` through a call or a copy at most 60 seconds old. A sensitive write asks `people` at once. In `quizzes` the group of a new attempt comes from the assignment that fits one of the student's groups; with two fitting groups the client must choose.
7. The envelope of events allows the actor roles student, teacher, admin, system. Extend the list for the new roles by the contract rules, readers first. `actor.role` is the role used for this action, never a list.
8. Events on `lms.users` keep their names and producer `auth` for the first release: `user.created`, `group.updated`. Add `role.changed` and `membership.changed` with ids, scope and dates, and a snapshot endpoint for services that keep a copy. `user.logged_in` and `user.logged_out` have no reader in any branch; retire them by a contract change, sign-in records live in Keycloak.
9. Double running: `people` is the only writer from the switch date. For one release `auth` answers its read routes from `people` and refuses writes with 410 and the new address. A nightly job compares both sides and reports a difference.
10. Then remove `services/auth`, its keys, its database user and `AUTH_*` from Compose, `.env.example`, `Makefile` and CI. The verifier accepts only `identity`. Keep a last dump until the owner agrees to delete it.
11. Web: `AuthUser.role` and `group_id` in `web/src/lib/auth/types.ts` become lists, and the pages ask "may this person do X" from `GET /me`. A person with two staff roles sees a switch of the view.

## Done when

- A person with the roles teacher and admin reviews a signal as teacher and opens the account list as admin. Today the table allows one role per user.
- A student in two groups sees the quizzes of both, and an attempt carries the right group.
- A teacher removed from a course gets a refusal on the next write and at latest 60 seconds later on a read.
- Giving a staff role without a second person, and confirming one's own role, both fail in the API and in the database.
- Every change of role, group and course access has an audit row with actor, target and time.
- Counts and hashes match after the move, and every id in quizzes, gradebook and submissions still finds its person.
- The M4 scenario passes without the container `auth`, and a token signed by the old key is refused.

## Do not

- No enrolment in course runs, subgroups or transfer rules; that is T-051. No CSV import; that is T-066.
- No OpenFGA; that is T-040.
- Do not store the reason of a role change as free text in an event.
- Do not delete the old database without the owner's yes.
