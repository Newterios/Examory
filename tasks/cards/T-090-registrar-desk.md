# T-090 A registrar manages calendar, timetable, rooms, people and groups on one desk

Owner: Syrym. Phase: 3. Depends on: T-066, T-072, T-073. Size: L. YouTrack: LMS-140.

## Goal

A registrar builds the trimester, plans lessons and rooms, and manages groups and enrolments on one desk. Before each save the desk shows which lessons, deadlines and defences change. An administrator manages accounts and roles there without any academic right.

## Read

- `documentation/product/academic-model.md` (objects, deadlines, change sets, tables)
- `documentation/security/access.md` (roles registrar and admin, step-up)
- `documentation/architecture/decisions/ADR-011-change-sets.md`
- `documentation/web/design.md`
- `documentation/web/references.md`

## Do

1. Build the area `/registrar` in `web/apps/app` with the views pattern of T-073 and the components of T-072. The services stay as they are: calendar (T-050), runs and groups (T-051), timetable (T-052), people (T-037), import (T-066), change sets (T-055). Read their OpenAPI files. When an endpoint is missing, add it in the owning module with its owner's review.
2. Calendar page: one row per week, one cell per date, kinds teaching, non-working, exam, FX retake, break, with the week number. Holidays show their name and the source link of the data file. "Move a day off" and "this Saturday follows the timetable of Monday" are actions on a date. States draft, approved, superseded; approving asks for a second look at the list of non-working days.
3. Timetable page: week grid by group, by teacher and by room, plus a plain table with the same data for keyboard and screen reader. A series has kind, weekday, bell slot, weeks (all, odd, even, chosen), room or link, teacher and groups. A joint lecture of three groups is one entry.
4. Clashes: room and teacher overlaps are refused by the database; show the other lesson with time and place beside the refused field. Overlaps of a student group are a warning that can be confirmed.
5. Change of one lesson: move, cancel, other room, substitute teacher, always with a reason. A cancelled lesson with an open deadline that depends on it needs another rule first; the service says which one.
6. Preview before each save: affected lessons, then moved deadlines (dates that move earlier first), defence days, and the number of students. The preview comes from the change set; approval is bound to its hash. A moved day saves the day with its lessons, then each course run is recalculated by its own job. Show "recalculating, 12 of 40 runs done, old dates still valid" and the list of students whose row failed.
7. People page: search, roles with scope (unit, run, group) and dates, several roles per person. Ending a role or a membership sets an end date; nothing is deleted. A new staff role needs the second person of the access table. A transfer closes one group membership and opens the next, and the page says which deadlines stay with the later date.
8. Rooms: building, code, capacity, state closed from and to. Closing a room lists its lessons.
9. Import tab: upload of CSV, then the diff of T-066 with created, changed, ended, conflicts and errors by file and line. A conflict with a change made by hand waits for a choice per row. The apply button names the numbers.
10. History tab: each change set with author, channel, time, reason and "undo", which creates a new change set.
11. An administrator without the role registrar sees only accounts, roles and settings. A registrar sees no certificates, grade drafts and signals.
12. Large lists: cursor pages from the server, filters in the address, 500 rows without a frozen page.

## Done when

- Playwright: a registrar creates the spring 2027 test calendar with 8 March, 15 March and 21 to 23 March as non-working, adds a series, moves a day off, sees the list of touched lessons and deadlines, applies it, and undoes it. It fails today, because there is no administration screen.
- A test compares the numbers in the preview with the rows that changed after apply; they are equal.
- Two registrars save a lesson into one room at once. One gets the clash with the name of the other lesson.
- Importing the same CSV twice shows "no changes" the second time, and a broken line names file and line.
- A request without a reason is refused by the service, and the page marks the field.
- The access test covers registrar, administrator, dean's office, teacher and student on each route of the desk. An administrator gets 404 on timetable changes, a registrar on certificates and signals.
- Timetable changes work by keyboard only, axe reports no violation, and the table view holds the same facts as the grid.
- The time zone stands beside times, and Kazakh dates are correct in Chromium.

## Do not

- No automatic generation of a timetable. The desk checks a plan made by people.
- No reading from the systems of the university. CSV files are the only way in.
- No attendance marks, orders, admission lists or grades here (T-083, T-079, T-082).
- No real names, room plans or timetables in fixtures or screenshots.
