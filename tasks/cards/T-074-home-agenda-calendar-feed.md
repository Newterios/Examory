# T-074 A student sees today, what is due and why, also in a calendar app

Owner: Syrym. Phase: 3. Depends on: T-072, T-073. Size: L. YouTrack: LMS-124.

## Goal

After sign-in a student or teacher sees what is next, what is due and what is late, over all courses. Each date says which rule set it and what changed last. The same dates appear in the person's own calendar app through a private address. Requirements: FR-85, FR-86, FR-91, FR-94.

## Read

- `documentation/product/academic-model.md` (parts "Deadlines are rules", "Which value wins")
- `documentation/product/university-today.md`
- `documentation/web/design.md`
- `documentation/security/access.md` (row "Calendar feed address")
- `documentation/web/references.md` (rows Home, Timetable, Calendar)

## Do

1. In module `academics` of `core` add `GET /api/academics/v1/me/agenda?from=&to=`, at most 62 days in one call. Items: `lesson`, `deadline`, `exam`, later `defence` and `office_hours`. Fields: kind, title, course run, start, end, time zone, room, state, `changed_at`, old value, link and reason key. Keep the kinds in a registry, so T-080 can add defences and office hours without changing the page.
2. Take deadlines only from the stored `effective` row of T-054. Do not calculate a date in the page or in the feed.
3. Home for a student at `/`: next lesson with room and time, what is due in the next 7 days, what is late. Home for a teacher: today's lessons, work that waits for grading, changes that wait for approval, held lessons without marks. Both see the news of the own school, runs and groups from T-051. A person with both roles sees both parts and can switch.
4. Agenda page `/agenda`: week view with days and hours on a wide screen, a list by day on a phone, "today" button, filter by course in the URL. A holiday shows its name and no lesson. A cancelled lesson stays visible as cancelled.
5. "Why this date" panel: call the `explain` route of T-054 and show value, winning level, who set it, when, and the later steps in plain words. A student sees only own data and public reasons. A date moved by an order reads "moved by order" without any reason of absence.
6. A changed value stands above the crossed-out old one with the time of the change, for 7 days (design value).
7. Private feed:
   - `POST /api/academics/v1/me/calendar-feed` creates an address with a random secret of at least 128 bits and shows it once; `DELETE` revokes it; a new one replaces the old one. The database stores only a hash;
   - `GET /api/academics/v1/feeds/{secret}.ics` answers with lessons, rooms, deadlines and exams, with a stable `UID`, a growing `SEQUENCE`, `STATUS:CANCELLED` for cancelled lessons, a time zone block for `Asia/Almaty`, and an `ETag`;
   - escape titles and fold lines as RFC 5545 asks, so a line break in a course title cannot add a field;
   - mask the secret in gateway and service logs, limit requests per address, and answer 404 to a revoked or unknown secret.
8. Settings page for the feed: create, copy, revoke, last use, and one sentence that calendars refresh slowly (Outlook can need more than 24 hours).
9. States for a missing part, from the `parts` field of T-073: timetable, deadlines, notices, search, exam service, risk analysis. Say what still works, for example "Timetable is not available. Handing in work still works." A missing risk result is "not assessed" and never "no risk".
10. Empty days explain themselves: "No lessons this week: break until 30 March" (invented example).

## Done when

- `GET /api/academics/v1/me/agenda` returns lessons and deadlines of two courses in one ordered list. Today the route does not exist.
- Two students of different groups see different dates for the same assignment, each with the correct reason. A property test compares page data, feed and `effective` row after 100 random changes.
- At 360 px the next lesson and the next deadline are visible without scrolling (Playwright checks the position).
- A moved lesson keeps its `UID` and raises `SEQUENCE`. A validator accepts the feed. A manual import into Google Calendar, Apple Calendar and Outlook is recorded with a date.
- A revoked address answers 404. The secret appears in no log line of a test run.
- The feed of a student with a grade, an absence, an order and a risk signal contains none of the four.
- With each part stopped in turn, home still renders and names that part.
- axe, keyboard and 200 % zoom checks pass in `kk`, `ru` and `en`.

## Do not

- No defence or office-hour logic here, only the place for these items. T-080 fills it.
- No link from Examory to an existing university calendar and no import of a personal calendar.
- No grade, attendance, excuse, order number or signal in the feed or in its address.
- No notification sending. Module `notifications` does that in T-100.
