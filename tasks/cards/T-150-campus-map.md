# T-150 A student finds a room from a lesson on the campus map

Owner: Syrym. Phase: 7. Depends on: T-075, T-080, T-141. Size: L. YouTrack: LMS-197.

## Goal

A student clicks the room of a lesson or a defence and sees the building, the floor, the way in words and the lessons of today. A visitor finds the same room by its code without signing in. This is the last task of the diploma. Requirements: FR-411 to FR-418.

## Read

- `documentation/product/campus-map.md` (content, list of data from the owner)
- `documentation/product/requirements/public-site-and-map.md` (FR-411 to FR-419)
- `documentation/product/academic-model.md` (timetable tables, calendar feed)
- `documentation/web/design.md` and `documentation/web/visibility.md`
- `documentation/engineering/performance.md` (web budgets)

## Do

1. Check the input first. The owner supplies floor plans, the room list and the written permission of the university to publish them. The repository is public, so a plan in git is already published. Without the permission commit no real plan, room list or photo. Build steps 2 to 7 on an invented building `DEMO`, set the board to `blocked` and write in this card what is missing.
2. Data. Put the map data in one folder of the public site from T-135: `rooms.json` and one GeoJSON file per floor. A room has a stable code, building, floor, type, names in kk, ru and en, a door point and an optional photo without people. Codes equal the codes in table `room` of core module `academics`. A renamed room keeps the old code as an alias. Lifts, stairs, entrances and corridor points are nodes of a graph, and each edge has a length and `step_free`.
3. Data check in CI. Refuse a double code, a room without a floor or a door, a node without a path to an entrance, a missing language and every room type on the excluded list (technical, security). The check prints file and code. Real data without a file that records the permission and its date also fails.
4. Route. Write a small pure TypeScript package: shortest path from an entrance or another room, with the option "without stairs", and the same path as numbered sentences in three languages. When no step-free path exists, the page says so and never falls back to stairs silently.
5. Public pages on `public-site`, static, in `/kk`, `/ru` and `/en`. The map page starts with the search field, then a list of buildings, then the plan. Search ignores case, spaces, dots and hyphens, and treats Cyrillic and Latin letters that look the same as equal. A room page shows code, building, floor, photo, the route in words and the plan. An unknown code gives 404 with the search field.
6. Plan. Draw each floor as SVG at build time, so it works without scripts and WebGL. MapLibre GL JS may add zoom and floor switching on top. Use a current version, at least 6.4.1, because older ones have a critical XSS advisory. Load it only on the map routes, after the user opens the zoomable plan, and serve all its files from our own host.
7. Lessons of today. `web` shows the room page to signed-in users with one more block. Core module `academics` gets a read route for the lessons of one room and one day: course title, kind, start, end, status. It returns no names of people and stays closed to MCP, CLI and bot tokens. A cancelled or moved lesson is shown as such. The public page has no lessons, only a link to the application.
8. Links. Fill `room.map_ref` through the room import of T-066, so the change has an author and an undo. Then the room code becomes a link on the lesson and course page (T-075), the agenda (T-074), the defence place (T-080), the exam page and in the private calendar feed. An online lesson has no room link. A room with no `map_ref` stays plain text.
9. Report. The registrar desk (T-090) lists rooms that current lessons use and the map does not have, and `map_ref` values that point to nothing.
10. Send `Permissions-Policy: geolocation=()` on the map pages. The code never asks for the position.
11. Tests: Vitest for route, search and data check; Playwright with axe for the path lesson, room, route in three languages at 360 px, at 200 % zoom, with the keyboard only, with scripts off and with WebGL off.
12. Update `documentation/product/campus-map.md`: what exists, how to change a room, who owns the data.

## Done when

- A Playwright test opens a lesson in the test calendar, follows the room link and sees code, floor, route and the lessons of today. It fails today, because no map code exists.
- Every room used by a lesson of the current term opens its page or is in the report of step 9; a script compares both lists and the difference is empty.
- The public room page, read without a session, contains no lesson, course or person.
- The route test finds a step-free path for a room on an upper floor, and an invented room without one gives the clear message.
- With JavaScript off and with WebGL off the search list, the room facts, the plan and the route text are still readable.
- The bundle report shows MapLibre only in the map routes, and the map page before that click stays inside the public site budget of 90 KB.
- The data check fails on a fixture with a security room and on real data without the permission record.
- A person who does not know the building finds five chosen rooms with the text route alone. The result is written down with date and number of people, also when it fails.

## Do not

- No live position, room booking, occupancy, 3D model or paid map service.
- No room or lesson data copied from the present university systems without an agreement.
- No public comment on a room. A form for wrong data (FR-419) is optional and gets its own card.
- No direct SQL change of `map_ref` on staging or production.
- Do not start before T-141 is `done`: nothing in Examory waits for the map.
