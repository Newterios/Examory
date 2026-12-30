# Events, APIs and tokens

Read this when you publish or read an event, add or change an endpoint, or need to know which token a service accepts.

The contract of events is `docs/03_architecture/events.md`: v0.2 on main, a v0.3 draft in open pull request #31. When this page and the contract differ, the contract wins. How to change it: skill `change-contract`. Decision: [ADR-008](decisions/ADR-008-events-and-apis.md).

## Rules for events

| Rule | State |
|---|---|
| JSON envelope with `event_id` (UUIDv7), `event_type`, `version`, `occurred_at`, `producer`, `actor`, `context`, `payload` | contract on main, code in #31 |
| Payload carries ids and facts. No name, e-mail, text of a student, medical data or file link | in #31, two exceptions below |
| State and event are saved in one transaction, a relay sends the event | in #31 |
| Delivery is at least once. A consumer stores `event_id` in the transaction of its effect | in #31 |
| Order holds for one partition key only. Student actions use the student id, course facts the course id | in #31, two exceptions below |
| Every type and version has a JSON Schema; producers validate their events against it | in #31 and later requests |
| Consumers ignore unknown optional fields | planned; today they reject them |
| Failed events go to `<consumer>.dlq` with the reason, and a tool replays them | planned |
| One service writes a topic, enforced by a Kafka account per service. Only `ai.risk` and `lms.audit` have a list of writers | planned |
| Topics are created from one file, automatic creation is off | file in #31; automatic creation is still on in Compose |

Kafka carries facts. Work with retries inside one service uses [River](decisions/ADR-018-jobs-and-long-processes.md) jobs in PostgreSQL.

## Topics today (all code in open pull requests)

| Topic | Events with a producer | Key | Days | Readers |
|---|---|---|---|---|
| `lms.users` | `user.created`, `user.logged_in`, `user.logged_out`, `group.updated` (#31) | user or group | 30 | none |
| `lms.courses` | `course.created`, `course.updated`, `material.viewed` (#43), `assignment.published` (#59) | course | 90 | #54, #67 |
| `lms.submissions` | `submission.created` (#59), `file.uploaded` (#58) | student | 365 | #48, #54, #67 |
| `lms.quizzes` | `quiz.started`, `quiz.answered`, `quiz.submitted` (#31) | student | 365 | #31, #54, #67 |
| `lms.grades` | `grade.assigned` (#56), `risk.reviewed` (#31) | course | 365 | #53, #54, #67 |
| `lms.exams` | `client.focus_lost`, `client.tab_switched`, `client.paste` (#49) | attempt | 90 | none |
| `ai.risk` | `risk.behavior_anomaly` (#31), `risk.plagiarism` (#48) | target | 365 | #31, #57 |
| `ai.analytics` | none | | 90 | none |

`lms.quizzes` has 6 partitions, the others 3, with one copy each. Adding partitions later moves keys to other partitions and breaks their order. So the final number is set before real data: 24 for `lms.quizzes`, 12 for the others, three copies (planned).

## Planned additions

Names are proposals until they are in `events.md`. Three groups of present types move to a new topic (`risk.reviewed`, `file.uploaded`, `client.*`) and are published on both for 30 days.

| Topic | Events | Writer | Key |
|---|---|---|---|
| `lms.schedule` | `calendar.approved`, `lesson.changed`, `news.published`, `news.withdrawn` | core | course run; the school for news of a school |
| `lms.policy` | `policy.applied`, `policy.effective_changed` | core | course run |
| `lms.attendance` | `attendance.effective_changed` | core | student |
| `lms.absence` | `absence.excused`, `absence.excuse_revoked` with student, order number and date, and the covered days, hours or lessons. No reason | absence | student |
| `lms.defences` | `defence.round_drawn`, `defence.entry_changed`, `defence.completed`, `defence.rebooking_granted`; no points | core | assignment |
| `lms.reviews` | `risk.reviewed`, moved from `lms.grades` | integrity-review | course |
| `lms.files` | `file.ready`, `file.rejected`, `file.deleted`; `file.uploaded` moves here | files | owner |
| `lms.code` | `code.judged`, a suggestion of points without code or output | coderun | submission |
| `lms.exams` | `content.lock_changed`; `exam.started` and `exam.ended` from the contract | exam | group or student |
| `lms.exam_telemetry` | `client.*`, `exam.agent_signal`, kept 7 days | event-collector | attempt |
| `lms.audit` | `audit.recorded` | every service | actor |
| `ai.risk` | `ai.assessment_state`: pending, not enough data, abstained, failed, no signal, signal | scorers | target |

A service that keeps a copy of another service's data also needs a snapshot endpoint, see [data.md](data.md).

## Gaps found in the reviews

| Gap | Found in | Fix |
|---|---|---|
| `grade.assigned` names no student, so every reader has to search | #56, #54, #67 | optional `student_id` and `revision` |
| The deadline is `due_at` in the producer and `deadline_at` in analytics, so it is lost | #59, #67 | `deadline_at` for assignments everywhere, changed in T-022 before the merge |
| `quiz.submitted` has no scoring version and no pass threshold; analytics writes 1 | #31, #67 | optional `scoring_version`, `pass_threshold` |
| `quiz.submitted` does not say whether the student may see the score | #31, #67 | optional `score_released`, and a release event |
| `quiz.submitted` cannot say that free answers still wait for points | planned question types | optional `unscored_points` (T-154) |
| `course.updated` carries id, status and revision, so nobody can keep a copy of members | #43, #50 | event for membership, snapshot endpoint |
| `risk.reviewed` shares a topic with grades and carries the teacher's comment | #31, #54 | own topic, comment stays in the service |
| `submission.created` and `file.uploaded` carry the file name chosen by the student, which often contains a person's name | #58, #59 | the name stays in `files`, the event keeps the id; changed in T-021 and T-022 before the merge |
| A student is told about every review decision, without the release step of FR-27 | #54 | event `risk.outcome_released` |
| An event is dropped after 10 failed attempts, about 51 seconds | #31 | dead-letter topic; a database outage never counts as a bad event |
| A consumer rejects an event with one new optional field | #31 | tolerant reading, strict writing |
| Agent signals stay 90 days, the specification says 7 | `events.md` | `lms.exam_telemetry` |
| `material.viewed` is keyed by course and `client.*` by attempt, against the general rule | #43, #49 | write the exception into `events.md` |
| `assignment.published` and `file.uploaded` have a schema and no text in the contract | #59, #58 | add the text |
| `text_ref` begins with `minio://`, and #71 removes MinIO | #59, #71 | opaque reference, both forms accepted for a time |
| `submission.updated`, `quiz.variant_replaced` are named without a producer or definition | main | define or remove |
| Analytics starts at the newest event and skips history | #67 | start at the oldest |

## HTTP API

Outside: REST with JSON. The web client, `examoryctl`, the MCP servers and the bot use the same endpoints. Inside: Connect with Protobuf, planned; present services call each other over REST.

| Topic | Rule | State |
|---|---|---|
| Path | `/api/<area>/v1/...`. The area is a domain name and stays when the code moves to another service | in #31 |
| Description | one OpenAPI 3.1 file per service, clients and tests generated from it | planned, no file in any branch |
| Lists | `limit` up to 100 and `cursor`, never a page number | in #31 |
| Object of another person | 404, the same answer as for a missing one | in #31 |
| Errors | `application/problem+json` (RFC 9457): `type`, `title`, `status`, `detail`, `code`, `request_id`, `errors` | in #31; #58 and #59 send many errors without a body |
| Error code | `code` is stable and in English. The client turns it into text in three languages | in #31, texts planned |
| Limits | 429 or 503 with `Retry-After`; the client adds a random delay | 429 in #31 |
| Repeating a command | `Idempotency-Key`, 8 to 128 characters, unique per user. Same key and body give the stored answer; another body gives 422 `idempotency_key_reused` | in #31 for submit and review, #56; #59 answers 409 |
| Parallel edits | `ETag` and `If-Match`; 412 on an old version, 428 when missing | in #31 for reviews; grades in #56 do not have it yet |
| Large changes | plan, diff, approval, apply through a [change set](decisions/ADR-011-change-sets.md) | planned |
| Live updates | server-sent events that name the object and its version only; the page then reads it with GET | planned |

Versions: a new optional field keeps `v1`. A removed or changed field needs `v2` beside `v1`. For events the old version is supported for 30 days; for the API it stays until the usage metric shows no calls (planned).

## Tokens

Today (#31) there is one user token: a JWT with one audience, `examory`, for all services. It lives 10 minutes and carries `sub`, one `role` and one `group_id`. A refresh token in a cookie lives 7 days, the session at most 30 days. `courses` (#43) and `files` (#58) accept a shared static secret for internal calls. These tokens do not say which client is acting or for which service they are meant.

Planned. Lifetimes are in [access.md](../security/access.md).

| Token | Issued by | Audience | Opens |
|---|---|---|---|
| Browser session: opaque value in an `HttpOnly` cookie | `web` | `web` only | pages and `/api` through `web` |
| Client token of an MCP client | `identity` | one MCP server | that MCP server, nothing else |
| Client token of `examoryctl` or the Mini App | `identity` | public API | the routes opened for this client; drafts, no approval |
| Internal user token | `identity`, by token exchange | one service | one service, for one user through one client |
| Attempt token | `exam` | `exam`, `event-collector` | saving and submitting one attempt. An extension gives a new token |
| File grant | `files` | file host | one file for one person and purpose |
| Service certificate for mutual TLS | platform | other services | the calls listed for this service |

- The internal token carries `sub`, `aud`, `azp` (client), `act` (calling service), `scope` and a grant id. Its type differs from the web token, so an old verifier refuses it.
- A service refuses every client except `web` until a route is opened by name ([ADR-012](decisions/ADR-012-delegated-access.md)). Scopes for grade writes, attendance writes, attempts, signals and question banks do not exist.
- A received token is never passed on. Tokens and personal data never appear in a URL. Two exceptions open nothing else: a signed storage link and the private calendar address.
- A sensitive change reads the role from `people`. A role inside a token can be old.
- Publishing a grade also needs the passkey signature of the teacher, see [grade-ledger.md](../security/grade-ledger.md).
