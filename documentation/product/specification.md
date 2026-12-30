# Specification, extended part

Read this when you need the exact requirement behind a task, want to add or change one, or prepare the acceptance of a module.

## Purpose

This page and the pages in `requirements/` say what Examory must do beyond the formal technical specification. They cover the whole wish list of the owner: study process, defences, excuses, all assignment types, code tasks, files, channels, public pages and the map.

| Document | Holds | Status |
|---|---|---|
| `docs/02_requirements/technical_specification.md`, version 1.2 of 30 December 2026 | FR-1 to FR-58, NFR-1 to NFR-16, AC-1 to AC-12, events, retention | formal document of the diploma, on main |
| this page and `requirements/` | FR-59 to FR-420, NFR-17 to NFR-40, AC-13 to AC-26 | proposal of the owner of 28 December 2026 (FR-420 added on 30 December), planned; the supervisor agrees with the wider scope ([feedback log](../../docs/10_supervisor_feedback.md), row 6) |

- Version 1.1 decides the acceptance of the diploma. No requirement here becomes a condition for it or for milestone M4 of 31 January 2027.
- Version 1.2 only adds targets in its section 5.1. The requirements and acceptance criteria are those of version 1.1, so "version 1.1" on this page and in the cards means both.
- The requirements of version 1.1 are not repeated here. Each module page ends with a list of those it extends or changes.
- Where the two differ, new work follows the extended part. The acceptance is checked against the formal document.
- The extended part has 362 functional requirements: 266 must, 76 should, 20 could.

## Form and numbers

1. One row holds one sentence with "shall", one priority, the actor and one check that can fail.
2. A number is given once. A withdrawn requirement keeps its number, with the word "withdrawn" and the reason.
3. The ranges below are the first issue. A later requirement takes the next free number of the whole list and goes to the page of its module.
4. Priority: `must` is needed to accept the extended version, `should` is planned and can be left out with a written reason, `could` is optional or comes after the diploma.
5. The actor is the person who uses the function. "Everybody" is any signed-in person. "System" marks a rule that holds without an action of a person.
6. A task card names the numbers it fulfils, usually at the end of its goal, and so does the test. A requirement that no card builds stands in [ideas.md](ideas.md) with the reason. A requirement counts as done when its check has run and the result is recorded.
7. A requirement that changes an event is written into `docs/03_architecture/events.md` first.

## Rules for all modules

- The invariants INV-01 to INV-36 in [invariants.md](../security/invariants.md) stand above every requirement.
- What is not allowed by name is refused. The service that owns the data checks the right at every request, and the id of somebody else's object looks like a missing one. Rights: [access.md](../security/access.md).
- The server clock decides. Times are stored in UTC and shown for `Asia/Almaty` with the zone.
- A repeated request or event has no second effect. Two people who edit the same thing see a conflict.
- Every change of a grade, mark, order, role, consent or course setting keeps the old value, the person, the time and the reason.
- Every screen has a state for loading, empty, failed and out of date.
- Rules of the university are settings. A value that nobody confirmed is never shown as official.
- Tests use invented people and data.

## Non-functional requirements

All values are targets and none is measured yet. "At p95" means that 95 of 100 cases are at least this fast, "at p99" that 99 of 100 are. Load, budgets, the way to measure and the web terms LCP, INP and CLS are in [performance.md](../engineering/performance.md). The stricter values replace nothing in the formal document. Its section 5.1 lists NFR-17 to NFR-21 as targets.

| ID | Category | Requirement | Verification |
|---|---|---|---|
| NFR-17 | Exam load | An exam start of 3,000 students behind one network address shall open attempts within 1 s at p99 with at most 0.1 % errors. | k6, 3,000 openings in 30 s, no answer 429 |
| NFR-18 | Exam data | Saving an answer shall take at most 200 ms at p95 and 500 ms at p99 at 450 saves per second. | the same load run; 1,000 runs with faults lose no confirmed answer |
| NFR-19 | Performance | Ordinary API operations shall answer within 300 ms at p95 under the design load (NFR-1: 500 ms with 100 users). | 15 minutes of mixed load |
| NFR-20 | Availability | The exam path shall succeed for 99.95 % of requests in announced exam windows and everything else for 99.9 % per month (NFR-11: 99 %). | request metrics and an outside probe |
| NFR-21 | Recovery | The loss of one node shall lose no confirmed write and last at most 60 s, and the loss of the site at most 5 minutes of data and 60 minutes (NFR-13: 24 h and 4 h). | monthly exercise with a report |
| NFR-22 | Study process | A change set or an order shall be visible in page, feed, bot and MCP within 10 s at p95. | time from the action to the last reader |
| NFR-23 | Defence | Sign-up shall take at most 150 ms at p95 at 500 requests per second, and the result of a draw shall appear within 15 s at p95. | 100 runs of 200 clients for 25 places without a double place |
| NFR-24 | Files | An upload shall have its receipt within 1 s at p95 and a PDF of 20 MB with 50 pages shall be readable within 10 s at p95. | 1,000 files in 10 minutes, no lost receipt |
| NFR-25 | Code tasks | A sample run shall show output within 1.5 s for Python and JavaScript, 3 s for C++ and Go and 4 s for Java at p95. | load script; all results within 3 minutes after an exam of 1,500 students |
| NFR-26 | Notices | An urgent notice shall reach the channel within 5 s at p95 while 5,000 others are sent. | test server with the limits of Telegram |
| NFR-27 | Live pages | A change shall appear on an open page within 1 s at p95 with 5,000 open streams. | k6 and a browser probe |
| NFR-28 | Web speed | The 75th percentile of real visits shall stay inside LCP 1.8 s and INP 150 ms for public pages, LCP 2.0 s and INP 200 ms for the application, and CLS 0.05 for both. | Lighthouse CI, then field data |
| NFR-29 | Accessibility | All screens shall meet WCAG 2.2 level AA (extends NFR-14 and NFR-15). | axe on every screen and state; keyboard and screen reader by hand before a release |
| NFR-30 | Languages | Every text of the interface shall exist in Kazakh, Russian and English with correct dates and sorting. | a missing key fails CI; a native speaker checks exam texts |
| NFR-31 | Separation | No identity except the web session of an assigned teacher, or of the registrar with a second person after closing, shall reach a grade write. | generated calls of every write route with every identity before each release, zero exceptions |
| NFR-32 | Grade proof | A ledger entry shall be verified within 60 s at p95, and a changed old entry shall raise an alarm within 5 minutes. | red-team script on a copy; monthly restore matches the outside checkpoint |
| NFR-33 | Access | A withdrawn staff right shall block writes at once and reads within 60 s. | test with a running session and an agent token |
| NFR-34 | Data location | Personal data, its backups and logs with user ids shall stay in Kazakhstan. | egress test, scan of storage abroad, list of data flows |
| NFR-35 | Retention | Every class of data shall have a period in [privacy.md](../security/privacy.md) and shall be deleted with its copies at the end. | restore an old backup and look for deleted records |
| NFR-36 | Detectors | A detector shown to teachers shall keep a false-positive rate of at most 5 % on average and 7 % in the worst quiz on data it has not seen. | 20 held-out simulated quizzes, then consented data; no group above 1.5 times the average |
| NFR-37 | Agents | A read tool of an MCP server shall answer within 300 ms at p95 at 200 calls per second. | k6; the set of hostile texts gives zero unapproved changes |
| NFR-38 | Security | The platform shall meet OWASP ASVS 5.0 level 2, with level 3 controls for `gradebook`, `absence` and keys. | rounds of [pentest.md](../security/pentest.md) on our own test installation; no open serious finding at release |
| NFR-39 | Operations | Every alert shall name an action in [runbooks.md](../operations/runbooks.md), and one trace id shall follow a request through all services. | exercise with a stopped database, broker and scorer |
| NFR-40 | Development | The whole system shall start on a laptop with Docker Compose from the same images as production. | a new clone runs the main scenario by the written commands |

## Acceptance criteria

Acceptance uses invented data, at least two course runs, three groups and every role.

| ID | Module | Pass condition |
|---|---|---|
| AC-13 | Academic model | A syllabus is approved, a run for three groups is published, one rule gives each group its own deadline, one group gets a change by a change set, and every reader shows the same dates. |
| AC-14 | Assignments | An assignment with 60 points for the work and 40 for the defence shows its criteria before the start; a draft, a late hand-in and a second attempt get the expected states. |
| AC-15 | Attendance | One certificate leads to an accepted request, an order, corrected attendance, a moved deadline and a new defence choice; the teacher sees no reason, and the revoked order restores the old values. |
| AC-16 | Defence | 200 students rank days for 25 places, the draw is repeated from its public record, a freed place goes to the waiting list, and the outcome reaches the grading form without points. |
| AC-17 | Code tasks | A Python and a Java task run with samples and hidden tests; a program that prints a success text gets zero; the score becomes a grade only after the release. |
| AC-18 | Files | A PDF and a DOCX are uploaded over a broken connection, checked, read in the browser and commented; a file with malware and a stopped scanner never lead to a readable file. |
| AC-19 | Exams | An exam with five question types starts for a simulated group of 3,000, survives a lost network and a stopped `core`, and a wrong question is corrected with a preview. |
| AC-20 | Grades | A group is published with one passkey check, a correction needs a second person, a direct change in the database raises an alarm, and admission lists rule, value and threshold. |
| AC-21 | Channels | One deadline is moved by command line, by MCP and in the web client with the same difference and approval; every forbidden route refuses every token; no template leaks a marker word. |
| AC-22 | Integrity and ML | A signal with a certificate of its error rate is reviewed, released and answered while the grade table stays unchanged; a small quiz gives "not enough data"; hostile text does not change a proposal beyond its limit. |
| AC-23 | Analytics | The dashboards of a student and a teacher match a hand-made example, a rebuilt store gives the same numbers, and a teacher of another group gets no data. |
| AC-24 | Public site and map | All public pages work without JavaScript in three languages, no page of the application can be found by a crawler, and five chosen rooms are found by the text route. |
| AC-25 | Whole story | One group goes through a term in the test calendar: lessons, one moved lesson, an assignment, an excuse, a defence, an exam, admission and final grades, without a manual change in a database. |
| AC-26 | Non-functional | NFR-17 to NFR-40 have a dated report with version and hardware; a missed target is written down as missed. |

## Traceability

"Extends" names the requirements of version 1.1. Phases: [migration.md](../architecture/migration.md).

| Module | New | Extends | Design | Owner in the target system | Phase | Accepted by |
|---|---|---|---|---|---|---|
| [Academic model](requirements/academic.md) | FR-59 to FR-104 | FR-1 to FR-5, FR-7 | [academic-model.md](academic-model.md) | `core`, `identity` | 1, 2 | AC-13 |
| [Assignments](requirements/assignments.md) | FR-105 to FR-126, FR-420 | FR-7, FR-9, FR-10, FR-16 | [assignments.md](assignments.md) | `core` | 2, 3 | AC-14 |
| [Attendance and excuse](requirements/attendance.md) | FR-127 to FR-162 | FR-10, FR-18 | [excused-absence.md](excused-absence.md) | `core`, `absence` | 2, 3 | AC-15 |
| [Defence and queue](requirements/defence.md) | FR-163 to FR-194 | FR-10 | [defence-queue.md](defence-queue.md) | `core` | 2, 3 | AC-16 |
| [Code tasks](requirements/code-tasks.md) | FR-195 to FR-225 | FR-7, FR-9, FR-17, FR-21, FR-22 | [live-coding.md](live-coding.md) | `coderun`, `judge-node` | 3 | AC-17 |
| [Files](requirements/files.md) | FR-226 to FR-252 | FR-8 | [files.md](../architecture/files.md) | `files` | 3 | AC-18 |
| [Quizzes and exams](requirements/exams.md) | FR-253 to FR-281 | FR-11 to FR-15 | [exams.md](exams.md) | `exam` | 3 | AC-19 |
| [Grades](requirements/grades.md) | FR-282 to FR-314 | FR-17, FR-20, FR-22, FR-25, FR-31, FR-34, FR-45 | [grade-ledger.md](../security/grade-ledger.md) | `gradebook`, `notary` | 1, 2 | AC-20 |
| [Channels](requirements/channels.md) | FR-315 to FR-350 | FR-18, FR-27 | [agents-and-bots.md](agents-and-bots.md) | `mcp-student`, `mcp-teacher`, `telegram`, `core` | 4 | AC-21 |
| [Integrity and ML](requirements/integrity-and-ml.md) | FR-351 to FR-379 | FR-21 to FR-28, FR-37, FR-38, FR-45 | [exam-integrity.md](../security/exam-integrity.md), [plan.md](../ml/plan.md) | `integrity-review`, scorers | 1, 5 | AC-22 |
| [Analytics](requirements/analytics.md) | FR-380 to FR-397 | FR-30, FR-33, FR-35, FR-36, FR-40, FR-43 | [analytics.md](analytics.md) | `analytics-api` | 5 | AC-23 |
| [Public site and map](requirements/public-site-and-map.md) | FR-398 to FR-419 | FR-5 | [visibility.md](../web/visibility.md), [campus-map.md](campus-map.md) | `public-site` | 6, end | AC-24 |

## Open questions for the owner

Until an answer exists, the third column holds.

| Question | Who answers | Used until then |
|---|---|---|
| Which FR-59 to FR-420 count for the acceptance of the diploma? The supervisor agrees with the wider scope | the team with the supervisor | version 1.1 decides the acceptance |
| Where is the approval of version 1.1 recorded? Closed pull request #60 names it, main shows milestone M3 as planned | supervisor | the text calls it the formal document |
| Threshold, value of a late and of an excused lesson, period for a request, period for an appeal | university | settings without an official default |
| Who signs an order, and do deadlines move at once or as a proposal to the teacher? | university | an officer of the dean's office signs; deadlines move at once |
| Who is the second person for a correction, and are synced passkeys enough? | university | one named person and one deputy for each run |
| Draw at 21:00 on the day before; names or only numbers on the board; number of repeats after "redo"; may an assistant examine? | owner | 21:00; names for members of the group; set by the teacher; only with the examiner role |
| May the ported parts of the queue product be published under MIT? | owner | no code is copied |
| How long are certificates, grades and signatures kept, and which system is the official record? | university, lawyer | no real data |
| May signed-in traffic pass through Cloudflare, and may data go to foreign AI assistants with consent? | lawyer, university | only public pages at the edge; assistants only in tests |
| May staff use Telegram for work? | university | switched off |
| May the catalogue and syllabi be public, and may AI companies train on public pages? | university, owner | catalogue off; training allowed as a proposal |
| How many students start one exam together, and where will the servers be? | university | 3,000; only the loss of one node is claimed |
| Which languages and libraries do the programming courses use? | teachers | the list on the page of code tasks |
