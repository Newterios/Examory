# T-098 A teacher prepares course changes with an assistant and approves them on the web

Owner: Aitbek. Phase: 4. Depends on: T-077, T-095. Size: L. YouTrack: LMS-150.

## Goal

A teacher can ask an assistant to compare groups, move deadlines or fill in a course, and gets one draft change set with a link. Nothing changes in the live course until the teacher approves exactly this difference on the review page of T-077. Requirements: FR-328 to FR-330.

## Read

- `documentation/product/agents-and-bots.md` (sections "Teacher MCP server" and "Approval")
- `documentation/architecture/decisions/ADR-011-change-sets.md`
- `documentation/architecture/decisions/ADR-004-grade-ledger.md`
- `documentation/product/requirements/channels.md` (FR-328 to FR-330)
- `documentation/security/access.md`

## Do

1. Work in `services/mcp/internal/teacher`. Use the public API of module `changes` and `academics` through generated clients. Scopes: `config:read` and `config:draft`. No other scope exists for this server.
2. Read tools:
   - `list_my_courses` and `search_course`: courses where the user has a teaching role now;
   - `get_course_config`: one section at a time, either the course base or the effective value for a group with its origin from the resolver of T-054;
   - `compare_groups`: only the fields that differ;
   - `get_config_schema`: the JSON Schema of the course files that `examoryctl` uses as well;
   - `list_submission_status`: counts per group and a link. It may also say how many point proposals wait, as a number.
3. Draft tools: `create_change_set`, `edit_change_set`, `discard_change_set`, `get_change_set`. The last one returns the server's difference, warnings (holiday, outside the term, before the needed lesson, inside an exam window), exact weekday and time, number of affected students, risk class and expiry.
4. `request_approval` returns the address of the review page. If the client declares URL elicitation, offer the same address that way. It must also work when elicitation is missing, cancelled or times out. The tool approves nothing and returns no token.
5. The service derives the channel `mcp-teacher` from the token and stores client and grant with the change set. An argument that tries to set channel, risk class, author or approval is refused by the schema.
6. Check rights in `changes` for each item and each affected group: the course lead edits the base, a group teacher only the values of the own group. A draft with one foreign group is refused as a whole and names the group.
7. Title and reason written by the assistant are stored with the mark "written by an AI client", and the review page of T-077 shows this mark. The summary of the change comes from server data only.
8. Limit one change set to 200 items (design value) and an assistant to its own drafts of the last 7 days.
9. Refuse keys that never belong here, with code `field_not_allowed`: grades, points of a person, attendance marks, excuse decisions, risk settings, quiz questions, personal exceptions. A new unknown key is refused by default.
10. Answers contain no student name, e-mail, university id, file name of a student, submission text, quote or proposed point. Counts below 3 are returned as "fewer than 3" (design value), because a small count can point to a person.
11. Texts from people come back as `untrusted_text`, as in T-097. Submission texts are never returned at all.
12. Add all tools to `services/mcp/tools.yaml` and write 20 task checks in `services/mcp/evals/teacher.yaml`. One of them turns an invented syllabus text into a valid change set.

## Done when

- A scenario test creates, edits and requests approval of a change set for two groups, and all effective values of the course are equal before and after. Today the tools do not exist, so the test fails.
- The approve and apply routes of `changes` answer 403 to a token of `mcp-teacher` with all scopes.
- An edit after the review page was opened makes the approval fail as stale.
- A practice teacher of one group cannot draft a change of the base or of another group.
- A scan of all answers on seeded data finds no name, e-mail, id or submission text of a student.
- The words grade, attendance, signal and excuse appear in no tool name, and `tools.yaml` has no scope beside `config:read` and `config:draft`.
- The 20 task checks pass in CI without a model.

## Do not

- Do not add `propose_grades`, `propose_attendance` or any similar tool. Corrections of grades have their own import with preview in the web client (T-082).
- Do not accept a "yes" from the chat or a confirmation token as approval.
- Do not change the rules or risk classes of T-055 here. A gap found there becomes a new card.
