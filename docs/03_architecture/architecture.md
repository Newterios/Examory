# Examory — System Architecture

Status: draft v0.3 (30 December 2026). Owner: Kaiyrbekuly Aitbek.

Change log: v0.3, after the supervisor agreed with the wider scope: the limit of one server is gone, section 5 separates the first step from the target, section 7 describes the target, Rust and pandas are no longer shown as runtimes. v0.2, after the supervisor review of 23 October 2026.

Sections 2 to 4 describe the first step, the services of the MVP. Section 7 describes the target that they grow into. On 30 December 2026 `main` holds no platform service; the services are in open pull requests.

**Document precedence.** When documents disagree, the order of truth is: `events.md` (event contract) → `technical_specification.md` (requirements) → this document (architecture) → `proposal.md` (scope). A conflict is fixed by changing the lower-ranked document in the same pull request.

## 1. Principles

1. **Event-driven.** Every meaningful learning action is published to Apache Kafka as an immutable event. Platform services write their own state to their own database and emit events; AI modules only consume events and publish risk signals back.
2. **Microservices with a single entry point.** Clients talk only to the API gateway (Nginx). Services communicate synchronously through REST/gRPC only when a request needs an immediate answer; everything else goes through Kafka.
3. **Human-in-the-loop.** No AI module changes a grade or blocks a student. AI modules produce `risk.*` events with a score and an explanation; the teacher sees them in the dashboard and makes the decision.
4. **Database per service.** No service reads another service's tables. Shared data is obtained through APIs or events.
5. **Privacy by design.** Video, webcam frames and exam-agent telemetry are collected only during an exam session, only with explicit student consent, and have a retention period.

## 2. Context

Editable diagrams: [context.puml](../04_uml/context.puml) (system context, C4) and [component.puml](../04_uml/component.puml) (component diagram, draft); PNG exports next to them. Technology decisions D1–D6 are justified in [technology_comparison.md](../07_analysis/technology_comparison.md). The component picture is from stage 1 and still names Rust/ONNX and pandas; the text of this document is newer.

![System context](../04_uml/context.png)

![Components](../04_uml/component.png)

```
Students, Teachers, Administrators
          │ HTTPS
          ▼
   ┌──────────────┐        ┌──────────────────────┐
   │ Next.js web  │        │ Exam client agent    │  (Windows, Go)
   └──────┬───────┘        └──────────┬───────────┘
          │                           │
          ▼                           ▼
   ┌──────────────────── Nginx API gateway ───────────────────┐
   │ auth │ users │ courses │ assignments │ quizzes │ grading  │
   │ notifications │ files │ exam-sessions │ analytics-api     │
   └───────────────────────────┬──────────────────────────────┘
                               │ events
                               ▼
                         Apache Kafka
                 ┌─────────────┼───────────────┐
                 ▼             ▼               ▼
         ML integrity    ML anomaly      Analytics module
         (Python)        (Python)        (Node.js)
                 └─────────────┴───────────────┘
                               │ risk.* / analytics.* events
                               ▼
                    grading / dashboards (teacher)
```

## 3. Services

### 3.1 Platform core (Go / Gin) — Kaiyrbekuly A.

| Service | Responsibility | Store | Publishes |
|---------|----------------|-------|-----------|
| `auth` | Registration, login, JWT access/refresh tokens (refresh in Redis), RBAC roles (student, teacher, admin, …) | PostgreSQL, Redis | `user.logged_in`, `user.logged_out` |
| `users` | Profiles, groups, enrollment of students into groups | PostgreSQL | `user.created`, `group.updated` |
| `courses` | Courses, modules, learning materials, enrollment of groups into courses | PostgreSQL | `course.*`, `material.viewed` |
| `assignments` | Assignments, submissions (text, files, code), deadlines, versions | PostgreSQL + MinIO | `assignment.published`, `submission.created`, `submission.updated` |
| `quizzes` | Question bank, test variants, attempts, per-question answers with timing | PostgreSQL | `quiz.started`, `quiz.answered`, `quiz.submitted` |
| `grading` | Rubrics, grades, weighted grade engine, teacher decisions on risk signals | PostgreSQL | `grade.assigned`, `risk.reviewed` |
| `notifications` | E-mail / in-app notifications, consumer of many topics | PostgreSQL | — |
| `files` | Upload/download through MinIO, presigned URLs, antivirus hook | MinIO | `file.uploaded` |
| `exam-sessions` | Exam session lifecycle, student consent, link between quiz attempt, webcam stream and client agent telemetry | PostgreSQL + MinIO (video) | `exam.started`, `exam.ended`, `exam.agent_signal` |
| `event-collector` | Thin HTTP/gRPC endpoint for the web client and the exam agent to push client-side events (focus lost, tab switched, paste) | — | `client.*` |

Stage-2 note (LMS-38): for M4 the minimal `users` responsibilities (admin-provisioned accounts, roles, groups, membership, `user.created`, `group.updated`) are implemented inside `auth`; they move to `users` when it is split out. Both services use the transactional outbox in `services/platform`.

Stage-2 note (M4): `grading` currently stores `risk.behavior_anomaly` signals and the teacher review (`risk.reviewed`); rubrics and grades (FR-16, FR-17) are not built yet. The behavioral anomaly module runs as `ml/service` (Python, own database `anomaly`), which wraps the frozen baseline in `ml/anomaly/` and publishes to `ai.risk`. Internal access checks against `courses` (`/internal/v1/access`, `/internal/v1/teacher-courses`) currently use REST over HTTP with a shared bearer token, whereas decision D4 specifies gRPC and ADR-008 plans Connect for internal RPC.

### 3.2 Exam session client agent (Go, Windows) — Kaiyrbekuly A.

Runs only during an exam session after the student's consent. Checks running processes, virtual cameras, remote-access tools, virtual machines and screen recorders through WMI and sends `exam.agent_signal` events. It never blocks anything on the student's machine; it only reports.

### 3.3 Personalized analytics module (Node.js / Express) — Shadiyarbek S.

Consumes `quiz.*`, `submission.*`, `grade.*`, `material.viewed`. Aggregates per student and per group in MongoDB/PostgreSQL. Produces:

- weak topics and material recommendations for the student dashboard (`analytics.recommendation`);
- group performance and at-risk students for the teacher dashboard (`analytics.group_risk`);
- recommended grade by rubric criteria with explanation and a summary of the student's previous work (`analytics.grade_suggestion`);
- test-variant leak detection by abnormal growth of pass rate per variant (`risk.variant_leak`). The signal is a candidate for teacher review only (FR-43–FR-45). Replacing the variant from the question bank is an explicit teacher action in `quizzes` after the signal is confirmed; it will publish `quiz.variant_replaced` with the confirming `risk_id` (events.md v0.3, LMS-37) and is recorded in the audit log.

### 3.4 ML modules (Python) — Akhanov Y.

| Module | Input events | Method | Output |
|--------|--------------|--------|--------|
| Plagiarism (text and code) | `submission.created` | shingles / MinHash, sentence embeddings, token-based code similarity | `risk.plagiarism` with matched submissions and similarity score |
| AI-generated text indicators | `submission.created` | perplexity / stylometric features, classifier | `risk.ai_generated` (signal only) |
| Behavioral anomalies in quizzes | `quiz.answered`, `quiz.submitted`, `client.*` | Isolation Forest, autoencoders on answer timing, answer patterns, score jumps, synchronous submissions | `risk.behavior_anomaly` |
| Proctoring (*should*, FR-52) | webcam frames from `exam-sessions`, `exam.agent_signal` | OpenCV, MediaPipe (face presence; gaze proxy exploratory). Deepfake detection is **out of scope** (proposal §6); only agent-reported virtual-camera signals are used | `risk.proctoring`; a fixture is used for acceptance while the model is not deployed |

Each module scores in its own Python service. A separate Rust/ONNX inference service is a *could* option with fixed trigger figures (technology_comparison.md D5).

Each module is evaluated on synthetic and open datasets with precision, recall and false-positive rate before integration. In the target a detector states its measured false-positive rate or answers "not enough data"; the scorer in open pull request #31 is not calibrated ([ADR-019](../../documentation/architecture/decisions/ADR-019-ml-calibrated.md)).

## 4. Data flow example: assignment submission

1. Student uploads a file in the web client → `files` stores it in MinIO → `file.uploaded`.
2. Student submits → `assignments` saves the submission → `submission.created` with file references and `text_ref`, a MinIO pointer to the extracted text (the text itself is never embedded in the event).
3. ML integrity consumes the event, compares with the corpus, publishes `risk.plagiarism` (score, matched submission IDs, explanation).
4. Analytics consumes the event, updates student progress, publishes `analytics.grade_suggestion` when the teacher opens grading.
5. `grading` stores risk signals next to the submission; the teacher sees them, decides, and `risk.reviewed` is published with the decision (confirmed / dismissed). Reviewed decisions become labelled data for evaluating false positives.

## 5. Infrastructure

- Docker Compose for local development (`docker-compose.yml` in repository root), one container per service.
- Nginx as API gateway and TLS termination in the first step and on a laptop.
- GitHub Actions: build and test on every pull request; image build on tags.
- First step (the MVP, shown first at milestone M4 on 31 January 2027): one staging server with Docker Compose. Memory and CPU of the full stack are measured there (LMS-34).
- Target (planned): Kubernetes with three failure domains, delivered from Git with Argo CD ([ADR-017](../../documentation/architecture/decisions/ADR-017-kubernetes-gitops.md)). The former limit of one server is dropped ([ADR-001](../../documentation/architecture/decisions/ADR-001-no-server-limit.md)). Compose stays the setup of a laptop and runs the same images.
- Personal data, its backups and personal files stay in Kazakhstan ([ADR-003](../../documentation/architecture/decisions/ADR-003-data-in-kazakhstan.md)). No hosting place with three failure domains is confirmed there. Until one is, the target is called "survives the loss of one node".

## 6. Decisions and open questions

| Question | Status |
|----------|--------|
| gRPC vs REST between services | Decided: REST/JSON at the gateway. Inside, Protobuf contracts served with Connect replace plain gRPC in the target (technology_comparison.md D4, [ADR-008](../../documentation/architecture/decisions/ADR-008-events-and-apis.md)). The services in open pull requests still use REST inside |
| Where extracted submission text is stored | Decided: S3 object storage, referenced by `text_ref` in `submission.created` (events.md §3). The product is MinIO in the present Compose file, Garage in open pull request #71, managed storage in Kazakhstan in the target ([ADR-014](../../documentation/architecture/decisions/ADR-014-files.md)) |
| Retention of exam recordings and agent telemetry | Decided as a proposal: 7 days after `exam.ended`, pending university approval (TS §6.2) |
| Automatic variant replacement | Decided: never automatic; teacher action with `quiz.variant_replaced` (LMS-37) |
| ML serving in Rust/ONNX | Deferred to *could*: Python serving, Rust only if measurements require it (technology_comparison.md D5, LMS-34) |
| Schema registry for Kafka events | Decided: JSON Schema files in `docs/03_architecture/schemas/`, CI refuses an incompatible change (planned). A registry server only when that check is not enough ([ADR-008](../../documentation/architecture/decisions/ADR-008-events-and-apis.md)) |
| Resource fit of the full stack on the staging server | Open until measured (LMS-34). The result sizes the first step and no longer decides the choice of Kafka or of the stores |
| Hosting in Kazakhstan with three failure domains | Open, no offer is confirmed ([ADR-017](../../documentation/architecture/decisions/ADR-017-kubernetes-gitops.md)) |

## 7. Target architecture (planned)

The target is the design for the wider scope of 28 December 2026. Nothing in this section is built. The full description is in [overview.md](../../documentation/architecture/overview.md), the order of the steps in [migration.md](../../documentation/architecture/migration.md).

| First step | Target | Reason | Record |
|---|---|---|---|
| `users`, `courses`, `assignments`, `notifications` as services | modules of one Go service `core`, each with its own schema and database role | one change of a deadline touches all of them | [ADR-002](../../documentation/architecture/decisions/ADR-002-modular-core.md), [ADR-010](../../documentation/architecture/decisions/ADR-010-academic-core.md) |
| `auth` with passwords | Keycloak as `identity`, with passkeys; roles and groups in `core` | several kinds of clients, fresh check before sensitive actions | [ADR-005](../../documentation/architecture/decisions/ADR-005-identity.md) |
| `quizzes`, `exam-sessions` | `exam`; attempts are prepared before the start | peak at the start, must work while other parts are down | [ADR-021](../../documentation/architecture/decisions/ADR-021-exam-continuity.md) |
| `grading` | `gradebook`, the only writer of grades, and `integrity-review` for signals | no path from a signal to a grade (FR-26) | [ADR-004](../../documentation/architecture/decisions/ADR-004-grade-ledger.md) |
| MongoDB for analytics | ClickHouse behind `analytics-api` | aggregation over many events | [ADR-009](../../documentation/architecture/decisions/ADR-009-analytics-clickhouse.md) |
| access token in the page | session cookie, tokens on the Next.js server | a script in the page cannot read a token | [ADR-006](../../documentation/architecture/decisions/ADR-006-web-bff.md) |
| none | module `defence`, services `absence`, `coderun`, `notary`, two MCP servers, `telegram`, a public site | wider scope, FR-59 to FR-420 | [index](../../documentation/architecture/decisions/README.md) |

Principles 1 to 5 of section 1 stay valid. Principle 4 also holds inside `core`: no query reads the schema of another module.

| Value | First step, condition for acceptance | Target |
|---|---|---|
| Load | 100 users at the same time, 20 events/s | 3,000 students start one exam together; an assumption until the university gives the number |
| Availability | 99 % per month (NFR-11) | 99.95 % in announced exam windows, 99.9 % per month for the rest (NFR-20) |
| Recovery | RPO 24 h, RTO 4 h (NFR-13) | loss of a node: no confirmed write is lost, back in 60 s; loss of the site: at most 5 min of data, back in 60 min (NFR-21) |

All values in both columns are targets. None has been measured on a running platform.
