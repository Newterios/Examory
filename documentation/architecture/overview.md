# Architecture overview

Read this when you need the whole system on one page: the parts, why they are separate, what happens at the start of an exam, and what we add only later.

## State on 28 December 2026

Main holds documents, the behaviour simulator, ML studies and a Compose file with databases and Kafka. It has no platform service and no web client. The present services are in open pull requests, one page each: [services](services/README.md). Everything below is planned unless a line names a pull request. The formal `docs/03_architecture/architecture.md` still describes one server with Docker Compose and excludes Kubernetes. The owner dropped that limit on 28 December 2026 ([ADR-001](decisions/ADR-001-no-server-limit.md)). The supervisor gets a note before `docs/` changes.

## Who and what is around the system

```mermaid
flowchart LR
  ST[Students] --> E[Examory]
  TE[Teachers] --> E
  DO[Dean's office,<br/>registrar] --> E
  AI[AI assistants] -->|narrow tokens| E
  CSV[Registrar files] -->|import| E
  RND[drand, public<br/>random numbers] --> E
  E -->|notice with a link| TG[Telegram]
  E -->|signed checkpoints| W[Outside witnesses]
```

Examory has no connection to the present university systems. Data comes in as files.

## Target structure

A modular core holds most of the domain. A part becomes its own service for one of four reasons: other trust, other load, other runtime, untrusted input ([ADR-002](decisions/ADR-002-modular-core.md)).

```mermaid
flowchart TB
  B[Browser] --> WEB[web]
  CH[MCP servers, CLI, telegram] --> CORE[core]
  WEB --> CORE
  WEB --> EX[exam]
  WEB --> GB[gradebook]
  WEB --> IR[integrity-review]
  WEB --> OT[files, absence, coderun]
  CORE --> K[(Kafka)]
  EX --> K
  K --> ML[scorers]
  ML -->|signals| IR
  K --> AN[analytics-api]
```

The signals also travel through Kafka. The picture leaves out the gateway in front of everything, `identity`, which issues all tokens, and the events of the other services.

| Part | Job | Why separate | Present code |
|---|---|---|---|
| `web` | pages, and the backend of the browser: it keeps the session and the tokens | trust, runtime | #63 to #66 |
| `core` | modules `people`, `academics`, `attendance`, `defence`, `changes`, `notifications` | default place | `courses` #43, `assignments` #59, `notifications` #54, groups in `auth` #31 |
| `identity` | Keycloak: sign-in, passkeys, tokens for all clients | trust | `auth` #31 |
| `exam` | quizzes, attempts, answers, exam sessions | load | `quizzes` #31 |
| `gradebook` | the only writer of grades | trust | part of `grading` #56 |
| `integrity-review` | risk signals and the teacher's decision about them | trust | part of `grading` #31, #57 |
| `absence` | excuses, certificates, orders | trust: medical data | none |
| `files` | uploads, checks, previews | untrusted input | #58, #71 |
| `coderun`, `judge-node` | runs student code | untrusted input | none |
| `event-collector` | browser events during an attempt | load, untrusted input | #49 |
| `anomaly-scorer`, `integrity-scorer` | Python detectors, produce signals | runtime | #31, #48 |
| `analytics-api` | dashboards from ClickHouse | load, runtime | #67, #68 |
| `mcp-student`, `mcp-teacher`, `telegram` | channels, hold no domain data | trust: outside clients | none |
| `notary` | checks the grade ledger and publishes proofs | trust: must be independent | none |
| `public-site` | static public pages | runtime; open to everybody | none |

## Why a modular core

Three people own everything. Moving the deadline of one group touches the timetable, the assignment, the defence day and the notice. With one service per domain this is several releases and several network calls. The pull requests already show the cost: with #50 every saved answer waits for `courses` over HTTP, and #70 has to remove that again.

Outside evidence points the same way. A [paper by Google authors](https://doi.org/10.1145/3593856.3595909) argues that microservices mix logical and physical borders (we read summaries, not the full text). A [controlled comparison](https://doi.org/10.1109/ACCESS.2022.3152803) found a monolith faster than its microservice version on one machine. An edge-first design was rejected because Cloudflare [Durable Objects](https://developers.cloudflare.com/durable-objects/reference/data-location/) and [R2](https://developers.cloudflare.com/r2/reference/data-location/) offer no Kazakhstan jurisdiction ([ADR-003](decisions/ADR-003-data-in-kazakhstan.md)).

Rules that keep the core splittable:

- One module is one directory `services/core/internal/<module>`, one schema and one database role. No query reads another module's schema. CI fails on a forbidden import, grant or topic.
- Modules call each other through generated Connect interfaces inside the process. Tests add delays, errors and repeats to these calls, so a module can move out later.
- A transaction stays inside one module, with a short written list of exceptions. Otherwise the other module learns the result from an event.

## Start of an exam

```mermaid
sequenceDiagram
  Client->>exam: prepare, before the start
  exam-->>Client: encrypted paper, attempt token
  Client->>exam: open, at the start time
  exam-->>Client: key, deadline
  Client->>exam: numbered answers, repeated until submit
  exam-->>Client: last number stored
  Client->>exam: submit with the last number
  exam->>Kafka: quiz.submitted
```

- Before the start, `exam` copies the times of each student from `core` and creates the attempts. During an attempt it calls no other service. The attempt token opens one attempt and nothing else, so saving continues when `core` or `identity` is down.
- The server clock decides. Answers wait on the device during a network loss. Late ones are kept apart for the teacher.
- Under load the platform refuses exports and analytics first, then agents and the bot, then browsing, then uploads. Answers come last.

Pull request #31 still creates the attempt inside the start request, with one insert per question. Rules and targets: [exams.md](../product/exams.md), [ADR-021](decisions/ADR-021-exam-continuity.md).

## What keeps signals and agents away from grades

```mermaid
flowchart LR
  T[Teacher with passkey] --> W[web] -->|signed command| G[gradebook] --> L[(Ledger)]
  S[scorers] --> R[integrity-review]
  R -. no path .-x G
  A[MCP, CLI, bot, defence, analytics] -. no write path .-x G
```

The missing path is enforced in several independent places, so one mistake does not open it:

| Layer | Rule |
|---|---|
| Network | only `web` reaches the port for grade writes |
| Token | no scope for grade writes exists for any other client |
| Command | publishing needs the teacher's passkey over the hash of the exact command |
| Database | `integrity-review` has no role in the gradebook database; ledger rows cannot be updated or deleted |
| Kafka | `gradebook` cannot read `ai.risk`; only `gradebook` writes `lms.grades` |

Deadlines, weights and rubrics also change results. They pass through [change sets](decisions/ADR-011-change-sets.md), and a published grade keeps the inputs it used. Details: [invariants.md](../security/invariants.md), [grade-ledger.md](../security/grade-ledger.md).

## On a laptop

The same images run with Docker Compose. Compose has one instance of each store, one Kafka broker, Garage as object storage and nginx as gateway. The cluster has replicas, managed object storage and Envoy Gateway. One route file produces the rules of both gateways. Student code runs in a plain go-judge container on the laptop and in a microVM in production. Profiles start only what a task needs. Today the stack of #31 starts with `make m4`; commands are in [commands.md](../engineering/commands.md), the cluster in [platform.md](../operations/platform.md).

## Capacity

All numbers are estimates for the load in [performance.md](../engineering/performance.md), 3,000 students who start together. The university has to give the real number. The only measurement so far is in #41: 20 events per second for 15 minutes on a laptop without a failed request.

| Moment | Estimate |
|---|---|
| Opening within 30 s, three calls each | 300 requests/s |
| Saving, one answer per 20 s | 150 writes/s, peak 450. At 20 ms each about 9 database connections are busy |
| Paper of 200 KB, downloaded over 10 minutes | 600 MB, 8 Mbit/s |
| Events of 1 KB at the peak | 450/s from saved answers and an assumed 150/s of other events: 600/s, 0.6 MB/s |
| 3,000 files of 10 MB in the last 10 minutes | 400 Mbit/s, sent straight to object storage |

One PostgreSQL primary per service should carry this. A load test has to prove it. The first real limit is elsewhere: the gateway of #69 allows 100 quiz requests per second for one address, and a campus shares one address. Limits must count accounts.

Load alone does not justify Kafka, ClickHouse or Kubernetes. The reasons are replay of events for ML, statistics over many rows, isolation of student code, and failover without a person.

## Later, with a trigger

| Addition | Trigger |
|---|---|
| A module leaves the core | a measurement shows other load, trust or runtime |
| Second site in another Kazakh city | the first real course, or a signed recovery target |
| Temporal | a third process that waits for people across services ([ADR-018](decisions/ADR-018-jobs-and-long-processes.md)) |
| OpenSearch | search p95 above 300 ms or failed Kazakh relevance tests, measured in T-069 and again with the text of files in T-156 |
| Cloudflare R2 for course material | measured traffic or latency shows the need |
| Debezium for the outbox | publish delay p99 above 1 s after the relay is split |
| PostgreSQL 19 | version 19.2 is out and an upgrade rehearsal passed |
