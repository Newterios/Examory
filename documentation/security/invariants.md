# Invariants

Read this when a task touches grades, attendance, excuses, exams, risk signals, sign-in, permissions, files, events, agents, AI features or personal data. These rules hold in every service, on a laptop and in production.

Main has no services yet. "In #NN" means the check is in that open pull request, "planned" means it does not exist. Until the target services exist, a rule about `gradebook` or `integrity-review` applies to `grading`, and one about `exam` to `quizzes`. If a task cannot keep a rule, stop and ask the lead. A rule changes only through a decision record reviewed by all three members.

## Grades

| Id | Rule | Why | How it is checked |
|---|---|---|---|
| INV-01 | Only `gradebook` writes grades, and only on a command given in the web client by an assigned teacher, or by the registrar with a second person in the cases named in [grade-ledger.md](grade-ledger.md). | One writer can be audited. | Endpoint for assigned teachers only: in #56. Test with every token type: planned |
| INV-02 | Integrity, ML, MCP, bot, CLI, defence, file and analytics parts have no route, scope, topic right or database role that reaches a grade write. | A bug or a stolen key there must stay harmless for grades. | Route, broker and database tests under each identity: planned |
| INV-03 | Publishing needs the teacher's passkey over the SHA-256 of the exact command. | A stolen session is not enough to publish. | Change one point after signing, expect refusal: planned |
| INV-04 | A ledger entry is never changed or deleted; a correction is a new entry with a reason and the signature of a second person. | History stays visible and favours need two people. | Append-only trigger: in #56. Owner role, hash chain, self-approval test: planned |
| INV-05 | A published grade keeps the rubric, weights, deadline and late rule it was published with; a later change gives the teacher a proposal. | Grades must not move through a side door. | Change each field through every channel and compare grades: planned |
| INV-06 | The administrator role gives no right to grade, review signals, or open evidence and certificates. | Running the system is a different job from judging students. | Evidence closed to admins: in #50. Full role matrix: planned |

## Risk signals

| Id | Rule | Why | How it is checked |
|---|---|---|---|
| INV-07 | A signal or its confirmation changes no grade, attendance, access or queue place, and sends no accusation. | A signal is a reason to look, and it can be wrong. | End-to-end test compares the result before and after a review: in #31 and #56 |
| INV-08 | Only a teacher assigned to the course and group opens evidence and decides; the student sees only a released outcome and can answer it. | Suspicion about a person is sensitive. | Course scope: in #50. Group scope, release step, answer: planned |
| INV-09 | A detector states its version and an error rate measured on quizzes or classes it has not seen, or it gives no signal; a missing signal proves nothing. | Teachers trust numbers that look exact. | Release gate per detector and item type: planned |
| INV-10 | A signal belongs to one attempt or submission, and nothing adds signals into a score of a person. | A lasting label is unfair, and the AI law restricts rating people. | Schema and API test for such fields: planned |

## Attendance and excuses

| Id | Rule | Why | How it is checked |
|---|---|---|---|
| INV-11 | Attendance is append-only, and an excuse changes the effective status only through a dean's office decision with an order number while the original mark stays. | Attendance can decide admission to an exam. | Apply one order ten times, revoke it, compare: planned |
| INV-12 | MCP, bot, CLI and queue never write attendance, and a QR scan is only a claim that the teacher confirms. | A photo of a code or a stolen token must not make somebody present. | Call every attendance route with each client: planned |
| INV-13 | The teacher sees "excused by order", number, dates and history, and never the document or the reason. | Even a visit to a doctor is protected medical information. | Marker words in a test certificate must not appear outside `absence`: planned |

## Attempts and exam lock

| Id | Rule | Why | How it is checked |
|---|---|---|---|
| INV-14 | The server clock decides start, deadline, order and lateness; client time is only a note. | The student controls the device. | Server-timed attempts: in #31. Wrong-clock tests: planned |
| INV-15 | An acknowledged answer is never lost, an attempt is finalised once, and a failed check or lost connection is an interruption, never evidence. | Honest students must not pay for our faults. | One final event per attempt: in #31. Outage drills: planned |
| INV-16 | A student never receives answer keys, hidden tests or thresholds, and cannot read questions before the start. | One leak spoils the exam for everybody. | Student view without keys: in #31. Marker strings in all answers and logs: planned |
| INV-17 | During a student's attempt or a supervised group session the services close course content, tutor and agent access of that course for these students. | The lock must also cover a client that avoids the MCP server. | Tests one second before and after each border: planned |

## Channels

| Id | Rule | Why | How it is checked |
|---|---|---|---|
| INV-18 | A token for MCP, CLI, Mini App or bot names its audience, client, acting service and scopes, and every route refuses it until that route opts in. | A new route must be closed by default. | A build fails for a route without a declaration: planned |
| INV-19 | Grade writes, attendance writes, attempts, signals and question banks never opt in. | No agent may touch results or detection. | Every such route with every token and scope gives 401 or 403: planned |
| INV-20 | Agents, CLI and imports create a change set, and a person approves that exact diff in the web client. | A text in a file can give orders to an agent. | Approve with an agent token, or edit after approval, expect refusal: planned |
| INV-21 | Telegram, push and e-mail never carry grades, reasons, medical facts or signals, in the text or in the link. | These copies leave our control. | Render all templates with marker values: planned |

## Files and code

| Id | Rule | Why | How it is checked |
|---|---|---|---|
| INV-22 | An uploaded file is untrusted until it is checked in a sandbox without network, and a scanner failure leaves it pending. | A parser is an easy target. | Text types and exact size only: in #58, #71. Hostile file set: planned |
| INV-23 | User files come from a separate domain without cookies, after an access check, and the id of somebody else's file looks like a missing one. | A file must not run as part of Examory or reveal that it exists. | Owner check: in #58. Role and file matrix: planned |
| INV-24 | Student code runs in a one-use virtual machine without network; the verdict is computed outside and its score is a suggestion. | Code can fake its own result. | Programs that print a pass or probe the host: planned |

## Identity and access

| Id | Rule | Why | How it is checked |
|---|---|---|---|
| INV-25 | Page scripts can read no token; the browser holds only an HttpOnly session cookie. | A script injection must not yield a reusable key. | HttpOnly refresh cookie: in #31. Access token out of the page, storage scan: planned |
| INV-26 | The service that owns the data checks role, relation and ownership on every read and write, and a failed check means refusal. | The interface and the gateway can be bypassed. | Negative tests: in #31, #50. Generated matrix: planned |
| INV-27 | Nobody gives rights to themselves: a staff role, a teaching mandate and a new staff passkey need a second person. | One stolen admin account must not become a teacher. | Try it with full admin rights: planned |

## Events and records

| Id | Rule | Why | How it is checked |
|---|---|---|---|
| INV-28 | A change and its event are written in one transaction, and a consumer applies one `event_id` once. | Lost and doubled events change results. | Outbox and `processed_events` with redelivery test: in #31 |
| INV-29 | A consumer trusts the broker identity of the producer; the producer name inside the message proves nothing. | Otherwise any container can invent a signal or an excuse. | Topic rights per service, publish with foreign credentials: planned |
| INV-30 | Events carry ids and facts, without names, e-mail, answer texts, medical data or free text about people. | Events are copied to many places and kept long. | Strict schemas: in #31; `risk.reviewed` still carries a comment |
| INV-31 | Grade, role, consent, evidence and certificate actions write an append-only audit record, even when the action is refused. | Without it nobody can answer a complaint. | `audit_log` in auth and grading: in #31. Other services, refusals: planned |

## AI features and personal data

| Id | Rule | Why | How it is checked |
|---|---|---|---|
| INV-32 | A model only suggests, and a person decides anything that changes a right or a result. | Article 19-1 of the personal data law, and models err. | No route from a suggestion to a grade: planned |
| INV-33 | Text from people is data for a model, which reads it without tools, network or credentials. | A submission can contain instructions. | Hostile prompt set before each release: planned |
| INV-34 | Personal data, its backups and telemetry stay in Kazakhstan; Modal gets only public or synthetic data. | Article 12 of the same law. | Egress test, launcher check of the data class: planned |
| INV-35 | Every class of data has a period of storage, and deletion reaches copies and is repeated after a restore. | Data that is gone cannot leak. | Restore an old backup and look for deleted records: planned |
| INV-36 | The public repository, logs, URLs and test data contain no secrets, personal data, student work or details of an unfixed hole. | Published history cannot be taken back. | Commit hook stops secrets, keys and `.env`. Name scan and full scan in CI: planned |

Details: [threat-model.md](threat-model.md), [access.md](access.md), [grade-ledger.md](grade-ledger.md), [exam-integrity.md](exam-integrity.md), [privacy.md](privacy.md).
