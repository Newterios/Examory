# T-073 Screens get names and live updates from one place

Owner: Syrym. Phase: 3. Depends on: T-040, T-054, T-069, T-070. Size: L. YouTrack: LMS-123.

## Goal

A screen asks the web server once and gets everything it shows, with names in place of ids. An open page learns about a change within 1 second at p95 (target NFR-27) without polling, and a restart of the server does not cause a wave of requests.

## Read

- `documentation/web/architecture.md` (parts "Backend for the browser", "Data layer")
- `documentation/architecture/events-and-apis.md` (topics, HTTP API)
- `documentation/security/access.md`
- `documentation/security/invariants.md` (INV-08, INV-25, INV-26, INV-30)
- `documentation/engineering/performance.md`

## Do

1. In `web/apps/app` add read views as route handlers of the Next.js server: `GET /api/views/home`, `GET /api/views/course/{runId}`, `GET /api/views/risk-review?cursor=`. Put the shared pattern into one module, so later tasks add a view by writing one file and one row in the access table.
2. A view calls the owning services in parallel with the identity of the user, with a timeout for each call. It returns `{data, parts: {<name>: ok | stale | unavailable, as_of}}`. One slow part never empties the page.
3. Names: module `people` gets a batch read `POST /api/people/v1/labels` with up to 100 ids. It returns `display_name` and `group_code` only for people the caller may see by the relations of T-040. For every other id it returns "not visible", the same answer as for an unknown id. The view shows "person not visible" and never the id.
4. Lists come sorted by the server with the Kazakh or Russian collation of the user. Do not sort names in the browser.
5. Send `Cache-Control: private, no-store` and an `ETag` on each view. The ETag depends on the content and the user. A repeat with `If-None-Match` answers 304.
6. Replace the ids on the dashboard, the course page, `/risks` and `/risks/{id}`. Ids stay only in the closed panel "technical details".
7. Put the search of T-069 into the page header: one field, results by kind (course, person, room), arrow keys and Enter, an empty state, and a state for "search is off".
8. Live path:
   - a small consumer command in `core` (group `web-live`) reads `lms.schedule`, `lms.policy`, `lms.defences`, `lms.files`, `lms.absence` and `grade.assigned` from `lms.grades`, and appends `{type, object id, version, audience}` to a capped stream in Valkey (Redis while Compose still has it). It does not read `ai.risk` or `lms.reviews`;
   - `GET /api/stream` sends server-sent events to the browser with the session cookie. It uses the id of the Valkey entry as event id and a comment every 25 s.
9. Check the rights for each event before sending. Keep a positive answer for at most 60 s. Close the stream when the session ends.
10. Resume by `Last-Event-ID` for the last 10 minutes (design value). If the entry is gone or Valkey was emptied, send `reset`, and the page reads its view again.
11. One stream per browser: the tab that holds a Web Lock opens it and passes events to the other tabs by `BroadcastChannel`. When that tab closes, another one takes over.
12. Avoid waves: the server sends a different `retry` between 1 and 6 s to each client; after an error the client waits a growing random time; a non-urgent change waits 0 to 5 s before the page reads again; several events for one object become one read. The place in the queue is urgent.
13. Write the two patterns into `documentation/web/architecture.md` in at most 20 lines.

## Done when

- A Playwright scan of all signed-in routes finds no UUID outside "technical details". Today `/risks` shows raw ids, so it fails.
- A teacher who asks for a label of a student of another group gets "not visible". The table test covers student, assistant, teacher, dean's office and administrator.
- With one service stopped, the home view answers inside its timeout and names the missing part.
- A moved lesson appears on an open page without reload. Cutting the connection for 30 s loses no change.
- Two tabs open one stream. Closing the first one moves the stream to the second.
- A student removed from a group receives no event of that group later than 60 s after the removal.
- A load script with 5,000 streams and a restart of the server shows reconnects spread over at least 5 s. Write the numbers and the hardware into the pull request.
- A test over all stream messages finds no name, point, reason or signal, and no route accepts a token in the URL.

## Do not

- Do not decide rights in the web server. The owning service decides, and a failed check means no data.
- No WebSocket, no GraphQL and no second backend for the browser.
- Do not route exam answers through this stream or through the views. The exam client talks to `exam` directly.
- Do not add views for screens that do not exist yet.
