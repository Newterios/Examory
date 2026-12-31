# T-066 Rosters, groups and the timetable are imported from CSV with a visible diff

Owner: Yerdaulet. Phase: 2. Depends on: T-037, T-052, T-055. Size: M. YouTrack: LMS-116.

## Goal

A registrar loads a new term from files and sees what will be created, changed and ended before anything is saved. Importing the same file again changes nothing.

## Read

- `documentation/product/academic-model.md`, section "Change sets"
- `documentation/architecture/decisions/ADR-011-change-sets.md`
- `documentation/security/privacy.md`
- `docs/01_proposal/proposal.md`, section 6

## Do

1. Requirement: FR-102 in `documentation/product/requirements/academic.md`. Put parsing and mapping into `services/core/internal/academics/app/importer`. People and memberships are written through the interface of module `people`.
2. Define six files with a header row and a documented profile: `people.csv`, `groups.csv`, `memberships.csv`, `enrolments.csv`, `rooms.csv`, `lessons.csv`. Name the columns after Edu-API terms where they exist (course template is a course, course offering a run) and write the mapping into the operations page for runbooks. OneRoster is a second mapping for later.
3. Every row has an external key of the source. Table `import_key` maps source, kind and external key to our id, with a hash of the last imported row. Table `import_batch` holds file hash, author, time and counts, and no copy of the rows.
4. Parser rules: UTF-8 with or without BOM, separator `,` or `;` as declared by the header, quoted fields, dates as `YYYY-MM-DD`, times as `HH:MM` in the zone of the calendar. Another encoding is refused with a clear text. Set limits for size, rows and field length. Unknown columns are errors.
5. Collect all errors with file, line, column and code, up to a limit; do not stop at the first one. One bad line blocks the import, and nothing is saved.
6. Build the diff from the database and `import_key`: create, change, end, unchanged, conflict. Order the operations: rooms and groups, people, memberships, enrolments, series and lessons.
7. The import is a change set of T-055 with channel `import`. The registrar approves it on the web. Enrolment and timetable changes use the checks of T-051 and T-052: a lesson on a holiday, a room clash, two groups on one day.
8. A person who is missing in the file is never deleted. The membership ends with a date. This happens only when the registrar marked the file as complete for the named groups; otherwise missing rows mean nothing. Work and grades of the person stay.
9. Conflict: the value changed in Examory after the last import and the file has another value. Show both with author and time and wait for a decision per row: keep, or take the file. The default is to keep.
10. A large change is suspicious: if more than a set share of memberships would end, ask for an extra confirmation with the count.
11. Imported people get no password and no message. Sign-in stays with `identity`. A role with rights above student in a file is refused; staff roles are given in the registrar desk by the rules of T-037.
12. The switch of T-047 keeps the import on synthetic data until the legal answers are recorded. Error messages and logs hold line numbers and external keys, no names or e-mail.
13. Export the same six files, so that a changed export can come back. Text that starts like a formula is written as text.
14. Add a generator for synthetic files (20,000 people, 400 runs, 60,000 lessons) under `services/core/internal/academics/app/importer/testdata/gen` and record the time of plan and apply.

## Done when

- A synthetic term is loaded from six files, and the second import of the same files shows zero changes. It fails today, because no import exists.
- A file with three errors returns three findings with file and line, and no row is saved.
- Removing one student from a complete membership file ends one membership, and the account and submissions are still there.
- A room changed by hand after the first import is listed as a conflict and keeps the manual value by default.
- A teacher and tokens of MCP, CLI and bot cannot apply an import.
- A file with an admin role, a wrong encoding, an oversized field or a missing column is refused with its own code.
- A fuzz test of the parser runs in CI for a fixed time without a crash.
- No test file contains a real person.

## Do not

- No interface to the present systems of the university and no scraping of a portal.
- No XLSX, OneRoster or Moodle import here: T-153 and T-089.
- No screen; the registrar desk is T-090.
