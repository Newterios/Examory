# Documentation map

Read this when you look for a page or meet a word you do not know; [the words](#words-used-on-many-pages) are at the end. Open one page, the one your task needs. `docs/` holds the formal diploma documents (approved requirements, diagrams, literature, article). This folder holds the living knowledge: what is true today and what we are building.

| You want to | Open |
|---|---|
| know where the project stands | [state/NOW.md](state/NOW.md) |
| decide about an open pull request | [state/pull-requests.md](state/pull-requests.md) |
| know what earlier sessions did | [history/INDEX.md](history/INDEX.md) |
| start as a team member (Russian) | [GUIDE.ru.md](GUIDE.ru.md) |

## Product

| Question | Page |
|---|---|
| What is Examory, for whom, what is in scope | [product/overview.md](product/overview.md) |
| What exactly must it do (specification from FR-59, one page per module in `product/requirements/`) | [product/specification.md](product/specification.md) |
| Which real problems does it solve | [product/university-today.md](product/university-today.md) |
| Calendar, timetable, syllabus, grading scheme, deadlines, overrides | [product/academic-model.md](product/academic-model.md) |
| Assignment and question types, rubric, late policy | [product/assignments.md](product/assignments.md) |
| Excuse, order, attendance, admission | [product/excused-absence.md](product/excused-absence.md) |
| Defence days, draw, queue | [product/defence-queue.md](product/defence-queue.md) |
| Coding tasks in the browser | [product/live-coding.md](product/live-coding.md) |
| Exam from preparation to result | [product/exams.md](product/exams.md) |
| MCP, command line, Telegram, notifications | [product/agents-and-bots.md](product/agents-and-bots.md) |
| Dashboards and metrics | [product/analytics.md](product/analytics.md) |
| Campus map | [product/campus-map.md](product/campus-map.md) |
| Ideas in their order, and requirements without a card | [product/ideas.md](product/ideas.md) |

## Architecture

| Question | Page |
|---|---|
| The whole system on one page | [architecture/overview.md](architecture/overview.md) |
| One service: API, tables, events, defects | [architecture/services/README.md](architecture/services/README.md) |
| Where data lives, backup, retention | [architecture/data.md](architecture/data.md) |
| Events, API style, tokens | [architecture/events-and-apis.md](architecture/events-and-apis.md) |
| Upload, processing and delivery of files | [architecture/files.md](architecture/files.md) |
| How we get from today to the target | [architecture/migration.md](architecture/migration.md) |
| Why something was decided | [architecture/decisions/README.md](architecture/decisions/README.md) |

## Security

| Question | Page |
|---|---|
| What must always hold | [security/invariants.md](security/invariants.md) |
| Threats, controls, tests | [security/threat-model.md](security/threat-model.md) |
| Who may do what | [security/access.md](security/access.md) |
| How grades are protected | [security/grade-ledger.md](security/grade-ledger.md) |
| Fair and safe exams | [security/exam-integrity.md](security/exam-integrity.md) |
| Personal data and law | [security/privacy.md](security/privacy.md) |
| Penetration test of our own test installation | [security/pentest.md](security/pentest.md) |

## Engineering

| Question | Page |
|---|---|
| Commands, ports, variables | [engineering/commands.md](engineering/commands.md) |
| Patterns of the code | [engineering/conventions.md](engineering/conventions.md) |
| Branches, commits, pull requests | [engineering/git.md](engineering/git.md) |
| Tests | [engineering/testing.md](engineering/testing.md) |
| Speed budgets | [engineering/performance.md](engineering/performance.md) |
| Traps | [engineering/gotchas.md](engineering/gotchas.md) |
| AI tools, skills, Claude Max | [engineering/ai-tools.md](engineering/ai-tools.md) |

## Web, ML, operations

| Question | Page |
|---|---|
| Web client structure | [web/architecture.md](web/architecture.md) |
| How it should look and speak | [web/design.md](web/design.md) |
| Good sites to learn from | [web/references.md](web/references.md) |
| Search engines and AI agents | [web/visibility.md](web/visibility.md) |
| Measured ML results | [ml/results-today.md](ml/results-today.md) |
| Research plan | [ml/plan.md](ml/plan.md) |
| GPU jobs and prices | [ml/modal.md](ml/modal.md) |
| Models in production | [ml/serving.md](ml/serving.md) |
| Cluster, releases, environments | [operations/platform.md](operations/platform.md) |
| Cloudflare | [operations/edge.md](operations/edge.md) |
| Metrics, logs, alerts | [operations/observability.md](operations/observability.md) |
| What to do when something breaks | [operations/runbooks.md](operations/runbooks.md) |

## Keeping it true

- A page describes the present state or is marked planned. Wrong text is corrected in the same task that made it wrong.
- One fact lives on one page. Others link to it.
- `node scripts/ai/check.mjs` finds broken links, unlisted history, cards that are not on the board and services without a page.

## Words used on many pages

| Word | Meaning |
|---|---|
| course run | one syllabus version taught in one term to its groups |
| overlay | the values that differ for one group or subgroup of a run |
| change set | one or more configuration edits with preview, approval and undo |
| effective deadline | the date that counts for one student after group differences and orders |
| signal | a reason for a teacher to look at one work; it changes no grade |
| to abstain | a detector says "not enough data" and gives no signal |
| false-positive rate (FPR) | share of honest attempts that get flagged |
| certificate | in absence pages a medical paper, in ML pages the stored proof of a detector's FPR |
| ledger | list of grade entries where nothing is changed or deleted; each entry holds the hash of the one before |
| checkpoint, witness | a signed summary of the ledger; an outside party that keeps it |
| passkey, step-up | sign-in with a key on a device; asking for it again before a sensitive action |
| outbox | table for events, written in the same transaction as the data and sent to Kafka later |
| relay | the part of a service that reads the outbox and sends the events to Kafka |
| dead-letter topic | place for events that could not be processed |
| marker words | invented words in test data; finding them in another place proves a leak |
| edge, origin | Cloudflare in front of the system; our own servers behind it |
| BFF | backend for frontend: the server that keeps the session and calls the services for the page |
| microVM | a very small virtual machine that starts fast and runs one job |
| go-judge | a program that runs untrusted code with limits on time and memory |
| Connect | a library for typed calls between Go services over HTTP |
| Debezium, Temporal, OpenSearch | tools we may add later: database changes as events, long processes with waiting, full-text search |
| MCP | Model Context Protocol, the way an AI assistant calls tools of another system |
| p95, p99 | 95 or 99 of 100 requests are at least this fast |
| RPO, RTO | how much recent data may be lost; how long a recovery may take |
