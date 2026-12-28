# T-097 A student asks an assistant for dates, news and own results and books a defence

Owner: Yerdaulet. Phase: 4. Depends on: T-057, T-063, T-073, T-075, T-080, T-095, T-096. Size: L. YouTrack: LMS-149.

## Goal

A student who connected an AI client to `mcp-student` gets short answers about lessons, deadlines, news, assignments and own published grades. The assistant can prepare a draft and choose a defence place by the same rules as the web. Handing in stays a click of the student on the web page. Requirements: FR-324 to FR-327, FR-330.

## Read

- `documentation/product/agents-and-bots.md` (section "Student MCP server")
- `documentation/product/requirements/channels.md` (FR-324 to FR-330)
- `documentation/product/defence-queue.md`
- `documentation/security/invariants.md`
- `documentation/architecture/files.md`

## Do

1. Work in `services/mcp/internal/student`. Call the owning services through a client generated from their OpenAPI files. No own rules, no database.
2. Open each needed route in the owning service by name for channel `mcp-student` with its scope, and add a row to the rights matrix of T-041. A route that is not opened answers 403.
3. Read tools and scopes:
   - `list_calendar` (`schedule:read`): lessons, deadlines, defences, exams from `GET /api/academics/v1/me/agenda` of T-074, so one tool calls one service;
   - `list_news` (API of T-051), `search`, `fetch`, `get_assignment` (`course:read`): the assignment with criteria, points, own deadline and the rule that set it, from the resolver of T-054;
   - `list_my_grades` (`grades:read`, asked separately): only published grades from the read route of `gradebook`;
   - `list_defence_days` (`defence:read`): days, own wishes, own place;
   - `get_absence_status` (`schedule:read`): state and dates only. The answer type has no field for a reason, a file or an order text. The tool gives a link to the web form for a new request.
4. Draft tool `start_submission` (`submission:draft`) for two cases:
   - chat client: creates or finds the draft and returns an address that holds only an id and needs the student's own session;
   - agent with a file system: it gives name, exact size and SHA-256 and gets one upload permission of T-057 for exactly this object, valid for minutes. It gives no right to hand in.
5. If the assignment has no draft record yet, add it to module `academics`: assignment, user, file references, hash, state `open`, `uploaded`, `handed_in`, `expired`. No tool accepts an attempt number, a time or a user id. A teacher can forbid agent uploads for an assignment; then the tool returns only the page. The channel of the upload is stored as a neutral fact.
6. Defence tools (`defence:write`): `set_defence_wishes`, `take_defence_place`, `leave_defence_place`. They call the routes of the web client from T-061 with an `Idempotency-Key`. A place given back is held for the short time from the policy, and the answer names the undo and its end.
7. Every text written by a person (news, titles, assignment texts, file names) is returned in a field `untrusted_text` with the role of its author. Structured data and the same data as JSON text are both present.
8. Follow the limits of T-095: 20 items by default, 50 at most, 40,000 characters. Errors have a code and one hint, for example `content_closed`, `scope_missing`, `draft_expired`, `place_taken`.
9. Add every tool to `services/mcp/tools.yaml` with true hints. A tool either reads or writes, never both.
10. Write 30 task checks in `services/mcp/evals/student.yaml`: question, expected tool calls, expected facts on seeded data, at least 5 each in Kazakh, Russian and English. CI replays the calls without a model. A run with real models belongs to T-106.

## Done when

- All 30 checks pass in CI. Today no student tool exists, so they fail.
- For every tool, two students in two groups never see an object of the other. A foreign id answers like a missing one.
- Marker words placed in an excuse reason, a certificate name, an unpublished grade, a risk signal and an answer key appear in no answer, error or log.
- The same defence request through web and MCP gives the same result, including the refusal after the guard time.
- `leave_defence_place` followed by undo within the hold time gives the same number back.
- Repeating `start_submission` five times creates one draft, and no tool changes the draft to `handed_in`.
- During an own attempt `get_assignment` returns `content_closed`, and `list_calendar` still works.
- An upload with another size or hash than announced is refused.

## Do not

- Do not add a tool that hands in work, uploads a certificate, answers a quiz or reads questions.
- Do not return names or places of other students.
- Do not send file bytes through a tool answer or argument.
- Do not offer anything here that the web client does not have.
