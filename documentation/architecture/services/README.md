# Services

Read this when you want to know which service owns something, whether it exists, and which page describes it.

State on 28 December 2026: `main` contains only the placeholders `services/README.md` and `analytics/README.md`. All service code is in open pull requests. The planned services have no code. The current state of the pull requests is in [NOW.md](../../state/NOW.md) and [pull-requests.md](../../state/pull-requests.md).

## Present services

| Service | Purpose | Owner | Data | Pull request | Page |
|---|---|---|---|---|---|
| `platform` | shared Go kit, a library | Aitbek | outbox and processed events tables in every service | #31, #69, #50 | [platform.md](platform.md) |
| `auth` | sign-in, sessions, accounts, groups | Aitbek | PostgreSQL `auth`, Redis | #31, #69 | [auth.md](auth.md) |
| `quizzes` | quizzes, timed attempts, answers, raw score | Aitbek | PostgreSQL `quizzes`, Redis | #31, #50, #70 | [quizzes.md](quizzes.md) |
| `grading` | risk signals, teacher review, grades of attempts | Aitbek | PostgreSQL `grading`, Redis | #31, #50, #56, #57 | [grading.md](grading.md) |
| `courses` | course content, teachers and groups of a course | Yerdaulet | PostgreSQL `courses` | #43 | [courses.md](courses.md) |
| `assignments` | assignments and submission receipts | Yerdaulet | PostgreSQL `assignments` | #59 | [assignments.md](assignments.md) |
| `files` | upload and download of student files | Yerdaulet | PostgreSQL `files`, object storage | #58, #71 | [files.md](files.md) |
| `event-collector` | browser events of an open attempt | Yerdaulet | Redis limits only | #49 | [event-collector.md](event-collector.md) |
| `notifications` | student inbox | Yerdaulet | PostgreSQL `notifications` | #54 | [notifications.md](notifications.md) |
| `anomaly-scorer` | behaviour signal for a quiz attempt | Yerdaulet | PostgreSQL `anomaly` | #31, #39, #40, #42, #52, #53 | [anomaly-scorer.md](anomaly-scorer.md) |
| `integrity-scorer` | text overlap between submissions | Yerdaulet | PostgreSQL `integrity` | #48 | [integrity-scorer.md](integrity-scorer.md) |
| `analytics` | metrics and dashboards | Syrym | MongoDB `examory_analytics` | #67, #68 | [analytics.md](analytics.md) |
| `web` | web client | Syrym | none | #63 to #66 | [web.md](web.md) |

The code folders are `services/<name>`, except `ml/service` (anomaly-scorer), `ml/integrity_service` (integrity-scorer), `analytics` and `web`. The owner is the person responsible for the area. The author of a single pull request can be another member.

## How a quiz answer reaches a teacher today

All of this is in open pull requests.

```mermaid
flowchart LR
  W[web] --> G[nginx gateway]
  G --> Q[quizzes]
  G --> R[grading]
  Q -->|quiz events| K1[lms.quizzes]
  K1 --> S[anomaly-scorer]
  K1 --> R
  S -->|risk.behavior_anomaly| K2[ai.risk]
  K2 --> R
  R -->|risk.reviewed| K3[lms.grades]
```

The signal ends at the teacher. A review does not change the score or the grade.

## What each present service becomes

| Present | Target | Record |
|---|---|---|
| `auth` | credentials and tokens move to `identity`; accounts, roles and groups move to module `people` of `core` | [ADR-005](../decisions/ADR-005-identity.md) |
| `quizzes` | service `exam` | [ADR-021](../decisions/ADR-021-exam-continuity.md) |
| `grading` | split into `gradebook` and `integrity-review` | [ADR-004](../decisions/ADR-004-grade-ledger.md) |
| `courses`, `assignments` | module `academics` of `core` | [ADR-010](../decisions/ADR-010-academic-core.md) |
| `notifications` | module `notifications` of `core` | [ADR-013](../decisions/ADR-013-telegram-doorbell.md) |
| `analytics` | `analytics-api` on ClickHouse | [ADR-009](../decisions/ADR-009-analytics-clickhouse.md) |
| `files`, `event-collector`, `anomaly-scorer`, `integrity-scorer`, `web` | keep their names, change inside | their pages |

## Planned services

All are described in [planned-services.md](planned-services.md). Why each one is separate from `core`: [overview.md](../overview.md).

| Service | Purpose |
|---|---|
| `identity` | sign-in, passkeys, OAuth clients (Keycloak) |
| `core` | people, academics, attendance, defence, notifications, change sets |
| `gradebook` | the only writer of grades |
| `integrity-review` | risk signals and teacher reviews |
| `absence` | certificates and orders of the dean's office |
| `coderun`, `judge-node` | code tasks |
| `telegram` | the bot, only holder of the bot token |
| `mcp-student`, `mcp-teacher` | access for AI clients |
| `notary` | independent check of the grade ledger |
| `public-site` | open pages for visitors and search engines |

A new part starts as a module of `core`. It becomes a service only for a different level of trust, load, runtime or untrusted input, see [ADR-002](../decisions/ADR-002-modular-core.md).

## Rules for every service

- One service owns each table. Others use its API or its events, never its database.
- A change of state and its event are written in one transaction through the outbox.
- Every public route checks role and ownership itself. The gateway and the web client are not the control.
- No service except `grading` today and `gradebook` later writes a grade, see [invariants.md](../../security/invariants.md).

Contracts and topics are in [events-and-apis.md](../events-and-apis.md), tables across services in [data.md](../data.md), the order of the move in [migration.md](../migration.md).

Service pages list functional defects. Findings about security are not published here because the repository is public. They are local files in `documentation/security/private/`: ask Aitbek for the notes of your task before you work on a service.
