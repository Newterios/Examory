# Requirements: API, command line, MCP, Telegram and notifications

Read this when you build or test the public API, `examoryctl`, the MCP servers, the Telegram bot, the Mini App or any notice.

Status: planned unless the first table says otherwise. Design: [agents-and-bots.md](../agents-and-bots.md). Reasons: [ADR-012](../../architecture/decisions/ADR-012-delegated-access.md), [ADR-013](../../architecture/decisions/ADR-013-telegram-doorbell.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed defaults or targets unless a source is named.

## What exists today

| Part | State |
|---|---|
| Inbox for students with deadline, grade and review notices | in open pull request #54 |
| Tokens that name client, audience and scopes; API description; all other channels | planned |

## Access for programs

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-315 | must | student, teacher | Examory shall publish one documented REST API that the web client, command line tool, MCP servers and bot all use. | The OpenAPI 3.1 file is compared with the running routes in CI; a route without a description fails the build. |
| FR-316 | must | system | Every service shall refuse the token of an agent, command line tool or bot on a route that is not opened for it by name. | A new route answers 403 to these tokens without any extra code. |
| FR-317 | must | system | No agent, command line tool or bot shall have a route, scope or tool to write grades or attendance, decide an excuse, read risk signals or question banks, or answer an attempt. | CI calls every such route with every token type; all calls are refused, and the tables stay unchanged. |
| FR-318 | must | student, teacher | `identity` shall show the name of the client and the requested rights before the first access. | Without consent no token is issued; reading grades is asked separately. |
| FR-319 | must | student, teacher | `web` shall list all connected clients with rights and last use and let the user revoke each one. | A revoked client is refused within 60 seconds (target). |
| FR-320 | must | administrator | `identity` shall stop all agent and command line traffic with one switch. | After the switch the web client works, and every other client is refused. |
| FR-321 | must | system | Every change through an agent, command line tool or bot shall be recorded with person, client, tool, object and result before it happens. | With a stopped audit store the change is refused; the record contains no text of the user. |
| FR-322 | must | student, teacher | Every function of these channels shall also exist in the web client. | A list of functions is compared with the list of web pages. |
| FR-323 | must | system | The services shall limit calls per user, client and tool and refuse agent traffic first during an exam. | 1,000 calls in a loop do not change the answer time of an exam that runs at the same moment. |

## Student MCP server

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-324 | must | student | `mcp-student` shall return the student's lessons, deadlines, defences, exams, news, released material, assignment details and released grades. | Two students and two groups are tested for every tool; no object of another person is returned. |
| FR-325 | must | student | `mcp-student` shall prepare a draft of a submission and return the page where the student hands it in. | No tool hands in work, and the draft page needs the student's own session. |
| FR-326 | must | student | `mcp-student` shall rank defence days, take a free place and give a place back by the rules of the queue. | The same requests through web and MCP give the same result. |
| FR-327 | should | student | `mcp-student` shall return the state and dates of an excuse request without the reason and the document. | Marker words from the request do not appear in the answer. |

## Teacher MCP server

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-328 | must | teacher | `mcp-teacher` shall return the configuration of the teacher's courses, the differences between groups and the number of submissions. | No answer contains a student name or the text of a submission. |
| FR-329 | must | teacher | `mcp-teacher` shall prepare one change set for one or several groups and return the link to its approval page. | After a full scenario by an agent the live course is unchanged until the teacher approves. |
| FR-330 | must | system | Both MCP servers shall return text written by people in a field marked as untrusted. | A set of hostile texts in news, tasks and file names leads to zero live changes in all runs. |

## Command line tool

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-331 | must | teacher | `examoryctl` shall download a course as files, check them, show the difference, apply it after approval and prepare an undo. | The whole cycle works on macOS, Linux and Windows with one test course. |
| FR-332 | must | teacher | `examoryctl` shall change one field for one group with one command. | Moving one deadline takes one command and one approval, at most 20 seconds in total (target, test with at least 3 teachers). |
| FR-333 | must | system | `examoryctl` shall apply only the difference that the teacher approved in the web client. | A plan changed after the approval is refused. |
| FR-334 | should | teacher | `examoryctl` shall return the difference as JSON and use separate exit codes for no change, error and change. | A CI job reads the result without parsing text. |
| FR-335 | could | student | `examoryctl` shall show a student their deadlines and upload a file to a draft. | The hand-in stays on the web page. |

## Telegram

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-336 | must | student | `telegram` shall link an account only when the student starts and confirms it in a signed-in web session. | A forwarded or expired link and an account that is linked elsewhere create no link. |
| FR-337 | must | system | A message in Telegram, push or e-mail shall contain no grade, reason, medical fact, risk signal or data of another person, neither in its text nor in its link. | All templates are filled with marker words in three languages; no marker leaves Examory. |
| FR-338 | must | student | `telegram` shall answer in a private chat with today's lessons, deadlines and defence place. | The same command in a group chat shows no personal data. |
| FR-339 | must | student | `telegram` shall let the student rank defence days, take a free place and give it back with buttons. | A button pressed twice, late or by another person has no second effect. |
| FR-340 | must | student | `telegram` shall accept no file and answer with a link to the upload page. | A document sent to the bot is not downloaded or stored. |
| FR-341 | should | student | `telegram` shall offer a Mini App with defence sign-up and the place in the queue. | Its token is refused on every other route. |
| FR-342 | must | administrator | Functions for teachers in Telegram shall stay off until the university confirms in writing that staff may use it for work. | The switch is off in a new installation, and turning it on is recorded. |
| FR-343 | must | student | `telegram` shall delete the Telegram identifier when the student unlinks it or leaves the university. | After unlinking no message is sent, and the identifier is absent from the database. |

## Notifications

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-344 | must | student, teacher | `notifications` shall write every notice to the inbox in the web client. | With Telegram, push and e-mail switched off no notice is lost. |
| FR-345 | must | student, teacher | `notifications` shall let the user choose for each kind of notice and channel: at once, daily, weekly or off. | Kinds: lesson, deadline, news, defence, request and order, published result, released review. The inbox cannot be switched off. |
| FR-346 | must | student | `notifications` shall send reminders by the student's own effective deadline and stop them after the hand-in. | A student with an extension gets the reminder for the new date only. |
| FR-347 | must | student, teacher | `notifications` shall hold notices from 22:00 to 08:00 unless they would be useless afterwards. | A deadline moved to 07:00 is announced in the evening; news waits for the morning. |
| FR-348 | must | system | `notifications` shall send one message for all effects of one change set on a person. | A change of five dates gives one message with five lines. |
| FR-349 | must | system | `notifications` shall send cancelled lessons, changed deadlines and "your turn is next" through at least two channels. | With Telegram blocked in a test the student is still told in time. |
| FR-350 | should | teacher | `notifications` shall let the author stop the unsent part of a wrong announcement. | After the stop no further message leaves; the inbox shows the correction. |

## Changes to the present specification

| Present | Change |
|---|---|
| FR-18 | Adds kinds, channels, quiet hours and preferences (FR-344 to FR-350) |
| FR-27 | A review outcome is announced only after the teacher releases it (FR-353). #54 does not do this yet |
| NFR-7 | Program access uses narrow tokens in addition to sessions (FR-316, FR-318) |

Acceptance scenario: AC-21 in [specification.md](../specification.md).
