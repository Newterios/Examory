# T-052 Recurring lessons become dated lessons without clashes or holiday lessons

Owner: Aitbek. Phase: 2. Depends on: T-050, T-051. Size: L. YouTrack: LMS-102.

## Goal

A registrar enters a repeating lesson once and gets real dated lessons with room, teacher and groups. The database refuses holidays and clashes, and every later change keeps the lesson id, a reason and a number.

## Read

- `documentation/product/academic-model.md`
- `documentation/architecture/events-and-apis.md`, section "Planned additions"
- `documentation/product/defence-queue.md`, sections "Live defence" and "Rebooking"
- `documentation/architecture/data.md`, section "Consistency"

## Do

1. Work in `services/core/internal/academics`. Requirements: FR-69 to FR-74 in `documentation/product/requirements/academic.md`.
2. Add tables (extension `btree_gist` is needed):
   - `room`: building, code, capacity, `map_ref` for the later campus map.
   - `series`: kind `lecture`, `practice`, `lab` or `seminar`, weekday, local start or bell slot, minutes, `weeks int4multirange`, room or online link, teacher.
   - `lesson`: series, local date and start, minutes, generated `tstzrange`, room, teacher, state `planned`, `held` or `cancelled`, `sequence`, reason.
   - `lesson_run`: lesson, run, calendar, date, day kind. A deferrable foreign key to `calendar_day` allows teaching days only. Two rows make a joint lecture of two runs, and the day must be a teaching day in both calendars.
   - `lesson_group`: lesson, run, group. A lecture for three groups is one lesson.
   - `lesson_change`: append-only history with old and new values, actor, reason, sequence.
3. Forbid overlaps of a room and of a teacher with `EXCLUDE` constraints over the time range; cancelled lessons do not count. An overlap of a student group is returned as a warning.
4. Write the generator: series and calendar days in, lessons out. It respects `follows_weekday`, chosen weeks such as odd weeks, and is idempotent on (series, week, weekday). A second run creates nothing and does not undo a manual move.
5. Implement four changes with a required reason: move, cancel, change room, change teacher. Each one keeps the lesson id, raises `sequence` and writes a row in `lesson_change`. A stable id is what the calendar feed, the defence module and attendance rely on.
6. A substitute teacher gets the rights for this lesson only. Write the relation to OpenFGA through the outbox path of T-040 and end it after the lesson.
7. Implement `DayImpact` from T-050 for lessons. Closing a day is refused until each of its lessons is moved or cancelled in the same call. Day and lessons commit together. Each affected run is then recalculated by its own River job; the run shows "recalculating" and old dates stay valid until the job is done. A run that fails goes to an error list and does not stop the others.
8. Changes to a lesson return a preview first (`/lessons/{id}/plan`) and are applied by its hash. The preview has a place for deadlines (T-054) and defence sessions (T-060). A cancel without a replacement is refused while an open deadline depends on the lesson; until T-054 exists the port answers "none".
9. Endpoints under `/api/academics/v1`: rooms, series, `GET /me/week?date=` with lessons and changes of the caller, `GET /runs/{id}/lessons`. Later modules add deadlines and defences to `me/week`.
10. Publish `lesson.changed` on `lms.schedule`, key run id, with lesson id, kind of change `moved`, `cancelled`, `room` or `teacher`, old and new values and sequence. A joint lecture gives one event per run.

## Done when

- A series for odd weeks creates lessons only in odd weeks, and a second run creates none. It fails today, because no timetable exists.
- Two parallel requests for one room and time give one lesson and one refusal, in 100 repeats.
- The database refuses a lesson on 15 March 2027 for each of the two runs of a joint lecture.
- A lecture for three groups is one row in `lesson` and three in `lesson_group`; the room is taken once.
- After a move the id is the same, `sequence` is higher by one, the history shows both dates and one `lesson.changed` event is in the outbox.
- Closing a day with lessons and without a decision for each is refused and changes nothing.
- A substitute can act in the one lesson and gets 404 for the next lesson of the series.
- Calendar rows, `GET /me/week` and the event show the same local time in `Asia/Almaty`.

## Do not

- No attendance (T-056), no iCalendar feed (T-074), no CSV import (T-066), no screens (T-090).
- Do not block a lesson because two groups of a student overlap; list it.
- Do not move all lessons of the university in one transaction.
