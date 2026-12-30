# Agents, command line and Telegram

Read this when you build or change an MCP tool, an `examoryctl` command, the Telegram bot, the Mini App or a notification, or when you need to know what these channels may never do.

## State on 28 December 2026

| Part | State |
|---|---|
| In-app inbox for students (deadline, grade available, review decision) | in open pull request #54; no e-mail, push or timed reminder. Review decisions need a release step before they may be shown |
| Tokens with own audience, client and scopes | planned; the token in open pull request #31 carries role and group only |
| MCP servers, `examoryctl`, change sets, Telegram bot, Mini App, web push, e-mail | planned, phase 4; they need identity, the academic core and change sets first |

## Why

MCP (Model Context Protocol) lets an AI assistant call functions of another system, called tools. A Mini App is a small web page inside Telegram. Students already write private bots and scripts to read their timetable, deadlines and grades from the present systems, see [university-today.md](university-today.md). Teachers repeat the same edit for every group by hand. An official channel with narrow rights is safer than scripts that hold a full password. Everything on this page is a second way to do something. The web client offers all of it, because some first-year students may be under 18, AI providers set age limits, and nobody has to accept a foreign provider or a messenger to study.

## Who can reach what

```mermaid
flowchart LR
  AI[AI assistant] --> MS[mcp-student]
  AI --> MT[mcp-teacher]
  T[Terminal] --> CLI[examoryctl]
  TG[Telegram] --> B[telegram]
  P[Browser] --> W[web]
  MS --> C[core and files]
  MT -->|drafts only| C
  CLI -->|drafts only| C
  B --> C
  W -->|approves| C
  W -->|passkey| G[gradebook]
  W --> I[integrity-review]
```

Agents, the terminal and the bot have no line to `integrity-review`. The diagram leaves out two read-only endpoints for `mcp-student`: the student's own released grades from `gradebook`, and state and dates of the student's own excuse request from `absence`.

## Access rules

1. A service refuses every token of an agent, the CLI or the bot until a route is opened for it by name. A new route is closed by default.
2. The user signs in at Keycloak and sees the client name, the requested scopes and a notice that answers go to that AI provider, possibly abroad. This consent is stored and can be withdrawn. MCP clients are registered by us in advance.
3. A client token never travels further. The server exchanges it for a token for one service, valid for 60 seconds (target), with the user, the client, the channel and the scope inside.
4. Rights are the intersection of the user's own rights and the scope. A teacher of one group cannot change another group through any channel.
5. Every state change writes an audit row first: user id, client, tool, object, decision. No prompt text, file text or names.
6. The user sees all connected clients in the profile and can revoke each one. Access ends when the term or the employment ends. An administrator can stop all agent traffic with one switch.
7. Limits count per user, client and tool. During an exam peak this traffic is shed early, before browsing and uploads.

Reasons: ADR-011, ADR-012 and ADR-013 in [decisions](../architecture/decisions/README.md). Roles: [access.md](../security/access.md).

### Lock during a quiz or exam

What closes, for whom and when is defined in [exams.md](exams.md#content-lock). The services enforce the lock, so it also covers a client that avoids the MCP server. The lock cannot remove what an assistant read before the start or stop an assistant that drives the student's own browser. Supervision and teacher review stay necessary, see [exam-integrity.md](../security/exam-integrity.md).

## Student MCP server

| Tool | Returns or does | Scope |
|---|---|---|
| `list_calendar` | lessons, deadlines, defences, exams | `schedule:read` |
| `list_news`, `search`, `fetch` | news and published material of own courses | `course:read` |
| `get_assignment` | text, criteria, points, own deadline and why it applies | `course:read` |
| `list_my_grades` | own released grades with criteria | `grades:read`, asked separately |
| `list_defence_days` | open days, own wishes, own place | `defence:read` |
| `get_absence_status` | state and dates; never the reason or the document | `schedule:read` |
| `start_submission` | creates a draft and returns the page where the student hands in | `submission:draft` |
| `set_defence_wishes` | ranks the days before the draw | `defence:write` |
| `take_defence_place`, `leave_defence_place` | takes a free place after the draw or gives one back; a place given back is held for a short time so the student can undo it | `defence:write` |

Handing in stays a click of the student on the web page, because it uses a real attempt. An agent with a file system may upload one file to the draft through a short-lived link for exactly that file. A teacher can forbid agent uploads for an assignment. The channel of an upload is stored as a neutral fact and is never a risk signal. A medical certificate is never sent through an AI client. Sign-up rules are the same in every channel, see [defence-queue.md](defence-queue.md).

## Teacher MCP server

| Tool | Returns or does |
|---|---|
| `list_my_courses`, `search_course` | own courses and their published content |
| `get_course_config` | one section, the course base or the effective value for a group with its origin |
| `compare_groups` | only the fields that differ between groups |
| `get_config_schema` | JSON Schema of the configuration |
| `list_submission_status` | counts per group; no names, no submission text |
| `create_change_set`, `edit_change_set`, `discard_change_set`, `get_change_set` | work on a draft and show its diff, warnings and exact dates |
| `request_approval` | returns the link to the approval page; approves nothing |

No teacher tool changes live data. Text written by people comes back in a field marked as untrusted, because a file or a news item can contain instructions for the assistant. The published advisory of a community Canvas server describes [this attack](https://github.com/vishalsachdev/canvas-mcp/security/advisories/GHSA-hmr8-mvr2-mvw5) and says that a confirmation token given to the assistant proves nothing about a human.

### Approval

The teacher approves on an Examory page that shows the diff from server data. Approval is bound to the hash of that diff; any later edit cancels it. The server decides the class of a change by its effect:

| Change | Approval |
|---|---|
| Cannot change a result: room, material, news, lesson text | one click in the web session |
| Can change a result after publication: deadline, points, criteria, attempts, late policy, defence rules, quiz window. Unknown fields count as this class | fresh passkey check |
| Weights, formulas, attendance threshold after publication | passkey, and a second authorised person |
| Grades and attendance marks | impossible in a change set |

A new change set can revert an applied one. Non-urgent notices wait a few minutes, so an early undo sends nothing.

## Command line: examoryctl

A course is a folder of YAML files with a schema: `course.yaml`, `schedule.yaml`, `assignments/*.yaml`, and `groups/<code>.yaml` with only the differences of one group. The files never hold student names, grades, tokens or quiz answers.

| Command | Does |
|---|---|
| `login` | sign-in in the browser; gives read and draft rights |
| `pull`, `validate` | downloads the course; checks the files |
| `plan`, `show` | the server computes the diff and warnings and stores the hash; nothing changes |
| `apply` | opens or prints the approval link, waits, then reports what was applied |
| `set` | a change set for one field |
| `diff-groups`, `history`, `revert` | compare groups, list change sets, prepare an undo |

```sh
examoryctl pull SE-WEB-2027 && cd SE-WEB-2027
examoryctl validate && examoryctl plan  # exit code 0 no change, 1 error, 2 changes
examoryctl apply cs_01  # waits for approval of exactly this diff
examoryctl set assignments.a3.due 2027-02-10T23:59 --group SE-2424 --reason "lab closed"
```

The plan warns when a date falls on a holiday, outside the term, before the needed lesson or inside an exam window of the group. The CLI uses the same REST API as the web client, so a script or a CI job can run `plan`, and a person still approves. `--json` prints the diff for scripts.

## Telegram bot and Mini App

- A message says that something changed and links to Examory. The service `telegram` is the only holder of the bot token.
- Linking starts in a signed-in web session and is confirmed there. A Telegram account that is linked elsewhere is refused.
- Commands: `/today`, `/deadlines`, `/defence`, `/settings`, `/unlink`, `/help`, `/privacy`, in a private chat only. A button carries a random id, and the owning service checks the person, the right and the version again when it is pressed.
- The Mini App covers defence sign-up and the place in the queue. Today's plan is the bot command `/today`. Uploads, grades, excuses and course editing open in the normal web client.
- Links in messages use a neutral address that is resolved after sign-in, so a preview does not show what the notice is about.
- Bot functions for teachers are behind a switch that stays off until the university confirms in writing that staff may use Telegram for work. [Government decree 1046 of 25 November 2026](https://zakon.uchet.kz/rus/docs/P2600001046) limits messengers for state and quasi-state staff; whether it covers the university is open. Teachers get web push and e-mail.

## Notifications

The in-app inbox is always written. Telegram, web push and e-mail are extra channels, each set to immediate, daily, weekly or off.

| Text class | Example | Where |
|---|---|---|
| Public | a lesson moved to another room | all channels |
| Own and harmless | assignment title, deadline, own defence time | all channels; Telegram only after stored consent, because its data for Kazakhstan users is kept [in the Netherlands](https://telegram.org/privacy/kz) |
| Doorbell | "You have an update in Examory" for a grade, a request or a released review outcome | all channels, same text for all three |
| Never outside Examory | grade values, reasons, health data, documents, risk signals, data of other people | web client only |

- Quiet hours are 22:00 to 08:00 by default. A change whose old or new time comes before the end of quiet hours is sent at once, silently.
- Reminders follow each student's own effective deadline, including an extension after an excuse. A moved deadline shows the new time and marks the old message as replaced.
- Cancelled lessons, changed deadlines and "your turn is next" go through web push together with Telegram. An accepted message does not prove delivery, so Telegram is never the only channel.

## Impossible by design

No agent, bot, CLI command or queue action can do the following. There is no tool, no scope, no route and no credential for it, and a test calls every such route with every token type. All rules: [invariants.md](../security/invariants.md). Personal data: [privacy.md](../security/privacy.md).

- write, change or publish a grade, enter defence points, write attendance or decide an excuse;
- read, create or review a risk signal, or tell that one exists;
- read a quiz question bank, answer keys or hidden tests, or start or answer an attempt;
- approve its own change set, or change roles, passwords or passkeys;
- read another student's work or grades.
