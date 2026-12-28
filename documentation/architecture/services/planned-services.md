# Planned services

Read this when you start one of the services below, or need to know what it will be responsible for. The targets of `exam`, `files`, `event-collector`, `analytics-api`, `web` and the scorers are on the pages of the [present services](README.md) they grow out of.

Everything on this page is planned. No code exists on main or in a pull request, except where a present service is named as the base. Routes and event names are working names: the contract is fixed in [events-and-apis.md](../events-and-apis.md) when a service is built. The phase numbers are those of the plan in [migration.md](../migration.md).

Three rules hold for all of them:

- Only `gradebook` writes grades. No token scope, network route or database role for it exists elsewhere.
- Attendance changes only through a teacher's mark or a recorded order of the dean's office.
- A service refuses tokens of MCP, CLI and bot on every route that was not opened for them.

## core

Phases 1 and 2. One Go image with modules. Each module has its own schema and database role, and no module reads the tables of another. Base: `courses`, `assignments`, `notifications` and the account part of `auth`.

| Module | Responsibility | Main data |
|---|---|---|
| `people` | persons, roles with validity, groups, stored consents | person, role assignment, membership, consent |
| `academics` | calendar, catalogue, course runs, timetable, assignments, receipts, rubrics, grading scheme, news | course version, run, lesson, assignment, submission, effective deadline, news item |
| `attendance` | marks and corrections | mark (append-only), excuse overlay by order number |
| `defence` | sign-up, draw, queue, result without points | round, session, entry, outcome, rebooking right |
| `notifications` | who gets a message, when, by which channel | notice, preference, delivery |
| `changes` | draft, diff, approval, apply, revert | change set, change item, approval |

- API: REST for web, CLI, MCP and bot; Connect interfaces between modules in one process.
- Events out: changes of courses, lessons and deadlines, attendance corrections, defence results, `submission.created`. Events in: `absence.excused`, `absence.excuse_revoked`, `grade.assigned` for a read-only copy.
- Trust: a computed setting shows its source. A change of points, weights, late rules or the need for a defence is a high-risk change set that a person approves on the web. The defence module never stores points.

Details: [academic-model.md](../../product/academic-model.md), [defence-queue.md](../../product/defence-queue.md), [ADR-010](../decisions/ADR-010-academic-core.md), [ADR-011](../decisions/ADR-011-change-sets.md).

## identity

Phase 1. Keycloak with its own database.

- Responsibility: sign-in, passkeys, step-up, sessions, OAuth clients for web, MCP, CLI and bot.
- Data: credentials, passkeys, clients, consents. No courses, grades or groups.
- API: OpenID Connect and OAuth 2 endpoints, public keys. The administration console is not public.
- Events: sign-in and security events for the audit log.
- Trust: MCP clients are registered in advance. A new passkey of a teacher can sign grades only after a second person has activated it.

Details: [access.md](../../security/access.md), [ADR-005](../decisions/ADR-005-identity.md).

## gradebook

Phase 1. Base: the grade part of `grading`.

- Responsibility: grade drafts, publishing, corrections, history.
- Data: mandate of a teacher, copy of the scheme version in use, draft, command with its signature, grade entry in a hash chain per course run. Points are integers. Own database.
- API: drafts with `If-Match`; `prepare` returns the exact command and a readable diff; publishing accepts the command with a passkey signature over its hash. Students read their own published grades.
- Events out: `grade.assigned` with identifiers. Events in: none from `ai.*` or `risk.*`.
- Trust: write routes accept only the web backend with a fresh sign-in of an assigned teacher, or of the registrar with a second person after closing. A correction after publication needs a reason and a second person. The service cannot read signals. From phase 6 on students and exports see an entry only after the `notary` has checked it.

Details: [grade-ledger.md](../../security/grade-ledger.md), [ADR-004](../decisions/ADR-004-grade-ledger.md).

## integrity-review

Phase 1. Base: the signal part of `grading`.

- Responsibility: signals, evidence, one teacher decision per signal, release of the outcome to the student, objections.
- Data: signal, review, objection, processing state. Own database, no grade column.
- API: list, evidence, review, release. For teachers of the course, on the web only.
- Events in: `risk.*` and the state of an assessment. Events out: `risk.reviewed`, on a topic of its own instead of `lms.grades`, and the released outcome.
- Trust: no route to `gradebook`. Signals stay hidden while a teacher grades the same work. A signal belongs to one attempt or submission, never to a person.

Details: [invariants.md](../../security/invariants.md), [exam-integrity.md](../../security/exam-integrity.md).

## absence

Phase 2. Separate because of medical data.

- Responsibility: request with a certificate, decision and order of the dean's office, revocation.
- Data: request, document encrypted with its own key, order with number and dates. Own database and own bucket.
- API: the student creates and sends a request; an assigned officer opens the document with a stated purpose, decides and issues the order.
- Events out: `absence.excused` and `absence.excuse_revoked` with student, dates and order number. No reason, no document, no diagnosis.
- Trust: teachers see "excused by order" and the history. Administrators cannot open documents. `mcp-student` has one read-only route for state and dates; the CLI and the bot have none.

Details: [excused-absence.md](../../product/excused-absence.md), [privacy.md](../../security/privacy.md).

## coderun and judge-node

Phase 3. `coderun` manages code tasks, `judge-node` runs untrusted code on separate hosts.

- Responsibility: problem packages, drafts, runs, test results as a suggestion.
- Data in `coderun`: problem version, draft, run, judgement, test result. `judge-node` stores nothing after a job.
- API: drafts and runs for students, packages and rejudging for teachers. A node connects to `coderun` itself, takes a job and returns outputs.
- Events in: `submission.created` with kind `code`. Events out: `code.judged` without code or hidden tests.
- Trust: one Firecracker microVM per job, without a network card. Expected outputs, checkers and the signing key stay in the judge part of `coderun`, on hosts that never run student code. A node returns outputs and never a verdict. No client route accepts a score; a teacher publishes the grade.

Details: [live-coding.md](../../product/live-coding.md), [ADR-015](../decisions/ADR-015-code-runner.md).

## telegram

Phase 4.

- Responsibility: webhook, commands and sending. The only process with the bot token.
- Data: linked chat, received update for a short time, one-use button actions. No grades and no message history of the university.
- API: webhook for Telegram; internal route for a message with a delivery id.
- Events out: result of a delivery.
- Trust: an account is linked only from a signed-in web session. A message says that something changed and links to Examory. Files and certificates are not accepted in the chat. Staff functions stay off until the university confirms in writing that they are allowed.

Details: [agents-and-bots.md](../../product/agents-and-bots.md), [ADR-013](../decisions/ADR-013-telegram-doorbell.md).

## mcp-student and mcp-teacher

Phase 4. Two programs with separate addresses, token audiences and network rules.

- Responsibility: tools for AI clients. They call the REST API of the owning services.
- Data: none, except an audit record without prompts and file text.
- API of `mcp-student`: calendar, news, course search, own released grades, status of own submissions and requests, defence places. Drafts and booking need their own scope; handing in stays on the web page.
- API of `mcp-teacher`: read course settings, compare groups, prepare a change set. Approval happens on the web page.
- Trust: no tool for grade or attendance writes, attempts, signals, question banks or certificates. The services close course content during a quiz; the MCP server alone is not the control. Text written by people is marked as untrusted.

Details: [agents-and-bots.md](../../product/agents-and-bots.md), [ADR-012](../decisions/ADR-012-delegated-access.md).

## notary

Phase 6 (T-136), after `gradebook`.

- Responsibility: checks every signature and chain link of the ledger again, publishes checkpoints to independent witnesses and time-stamp services.
- Data: own copy of public keys and mandates, own checkpoints.
- API: check of a receipt without name or grade. Events out: entry sealed or rejected, security alert.
- Trust: another identity and other credentials than `gradebook`, read-only access. Only the checkpoint leaves Kazakhstan, entries stay. It shows a manipulation and cannot prevent it.

Details: [grade-ledger.md](../../security/grade-ledger.md), [ADR-022](../decisions/ADR-022-notary.md).

## public-site

Phase 6. Static pages in Kazakh, Russian and English on a separate host.

- Responsibility: landing page, documentation, public course catalogue.
- Data: published texts only, no person except by a published role. The catalogue is off until the university agrees. API: none. Events in: a public page was published or removed.
- Trust: no session, no cookie of the application, no access to internal services.

Details: [visibility.md](../../web/visibility.md), [ADR-020](../decisions/ADR-020-public-and-app-hosts.md).
