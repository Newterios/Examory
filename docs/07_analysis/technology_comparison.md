# Technology comparison

Each key decision lists 2–3 alternatives, the criteria that matter for Examory, and the choice with the requirements it serves. Requirement IDs refer to `docs/02_requirements/technical_specification.md`.

Change log: 30 December 2026, after the supervisor agreed with the wider scope: section "From the first step to the target" added, arguments that rested on one server revised in D2, D3 and D5, D4 names Connect. 23 October 2026: D3a and D5 revised after the supervisor review.

## Summary of decisions

| # | Decision | Chosen | Alternatives considered | Main driver |
|---|----------|--------|-------------------------|-------------|
| D1 | Core service platform | Go (Gin) | Node.js (NestJS), Python (FastAPI) | NFR-1 latency, NFR-11 availability, team experience (EduLMS) |
| D2 | Event bus | Apache Kafka | RabbitMQ, NATS JetStream | NFR-12 replay and deduplication, 365-day retention of learning events |
| D3 | Data storage | PostgreSQL + MongoDB + Redis + MinIO | PostgreSQL only; MongoDB only | Relational integrity for grades (NFR-16) vs flexible aggregates for analytics |
| D4 | Synchronous service interaction | REST/JSON externally, gRPC internally | REST everywhere; events only | FR-9/FR-14 need immediate acknowledgements; typed contracts between Go services |
| D5 | ML inference serving | Python services (FastAPI) for all models in the MVP; Rust (Axum) + ONNX Runtime only as a *could* option if measurements require it | Rust/ONNX from the start; Triton / TorchServe | Target load (20 events/s, NFR-3 10 s) is within reach of a Python service; MinHash/LSH is not an ONNX model |
| D6 | Web client | Next.js (TypeScript) | React SPA (Vite), Vue/Nuxt | SSR for dashboards, team experience, Chart.js/Recharts ecosystem (NFR-14, NFR-15) |

## From the first step to the target

The comparisons below were made for the first step: one server, 100 users, 20 events/s. The target design has no limit of one server ([ADR-001](../../documentation/architecture/decisions/ADR-001-no-server-limit.md)). It is planned, not built. The records hold the alternatives and the reasons for the target.

| # | First step (MVP) | Target | Record |
|---|---|---|---|
| D1 | Go, one service per area | Go; the academic areas become modules of one service `core` | [ADR-002](../../documentation/architecture/decisions/ADR-002-modular-core.md) |
| D2 | Kafka with one broker | Kafka with three brokers; NATS is no longer the planned fallback | [ADR-008](../../documentation/architecture/decisions/ADR-008-events-and-apis.md), [ADR-017](../../documentation/architecture/decisions/ADR-017-kubernetes-gitops.md) |
| D3 | PostgreSQL, MongoDB, Redis, S3 object storage (MinIO in the present Compose file, Garage in open pull request #71) | PostgreSQL, ClickHouse for MongoDB, Valkey for Redis, managed object storage in Kazakhstan; Garage on a laptop, in CI and on staging | [ADR-009](../../documentation/architecture/decisions/ADR-009-analytics-clickhouse.md), [ADR-014](../../documentation/architecture/decisions/ADR-014-files.md), [ADR-017](../../documentation/architecture/decisions/ADR-017-kubernetes-gitops.md) |
| D3a | Node.js for analytics | stays, reads ClickHouse | [ADR-009](../../documentation/architecture/decisions/ADR-009-analytics-clickhouse.md) |
| D4 | REST outside. The services in open pull requests also use REST inside | REST outside, Protobuf contracts with Connect inside | [ADR-008](../../documentation/architecture/decisions/ADR-008-events-and-apis.md) |
| D5 | Python | stays; a detector states its false-positive rate or answers "not enough data" | [ADR-019](../../documentation/architecture/decisions/ADR-019-ml-calibrated.md) |
| D6 | Next.js | stays; its server keeps the session and the tokens, the public site is separate, charts use Observable Plot | [ADR-006](../../documentation/architecture/decisions/ADR-006-web-bff.md), [ADR-020](../../documentation/architecture/decisions/ADR-020-public-and-app-hosts.md) |

## D1. Core service platform

| Criterion | Go (Gin) | Node.js (NestJS) | Python (FastAPI) |
|-----------|----------|------------------|------------------|
| p95 latency under 100 concurrent users (NFR-1 ≤ 500 ms) | Compiled, goroutines; lowest resource use per request | Good for I/O-bound; single-threaded CPU | Good I/O; CPU-bound work needs workers |
| Static typing and contract safety (gRPC, D4) | Native protobuf/gRPC tooling | TypeScript; gRPC via community packages | Type hints; gRPC via grpcio |
| Kafka client maturity | segmentio/kafka-go, confluent-kafka-go | kafkajs | confluent-kafka-python |
| Deployment footprint | Single static binary per service, small images | Node runtime per image | Python runtime per image |
| Team experience | Team lead built EduLMS (10 Go services) | Analytics owner uses Node | ML owner uses Python |
| Risk | Verbose error handling; fewer batteries included | Memory per instance higher | GIL for CPU-bound paths |

**Decision:** Go for the ten core services. Node.js remains the platform of the analytics module (owned by the analytics engineer, I/O-bound aggregation over Kafka), Python for ML training and most inference. Polyglot boundaries are explicit through the event contract, so each owner uses the stack they are productive in.

## D2. Event bus

| Criterion | Apache Kafka | RabbitMQ | NATS JetStream |
|-----------|--------------|----------|----------------|
| Replay of history for new consumers (NFR-12, re-training on past events) | Log-based, consumers re-read from any offset | Queue semantics; messages gone after ack unless streams plugin | Stream with replay, retention policies |
| Long retention (365 d for `lms.quizzes`, `ai.risk`) | Designed for it | Not designed for long retention | Supported but less mature tooling |
| Ordering per key (one student's events in order) | Partition key guarantees order | Per-queue only | Per-subject |
| Ecosystem and tooling (UI, schema registry, connectors) | Kafka UI, Schema Registry, Connect | Management UI | NATS CLI |
| Operational weight on the one server of the first step | KRaft single node is acceptable; ~1 GB RAM | Light | Lightest |
| Team experience | Used in EduLMS | — | Used in EduLMS v2 (course project) |

**Decision:** Kafka. Replay and per-key ordering are required by the analytics deduplication rule (FR-39) and by ML re-processing; the event contract's retention table assumes a log, not a queue. NATS was the lighter option. Revised 30 Dec 2026: it is no longer the planned fallback, because the consumers and the replay tool in the open pull requests use Kafka and the limit of one server is gone (ADR-008).

## D3. Data storage

| Criterion | PostgreSQL + MongoDB (+ Redis, MinIO) | PostgreSQL only | MongoDB only |
|-----------|----------------------------------------|-----------------|--------------|
| Transactional integrity of grades, rubrics, consent records (NFR-16 audit, FR-17) | PostgreSQL | Yes | Multi-document transactions exist but weaker tooling |
| Flexible, evolving aggregates for analytics and notifications | MongoDB | JSONB can cover it | Native |
| Refresh tokens, rate limits, sessions (FR-1, NFR-7) | Redis | Possible but misuse of PostgreSQL | Possible |
| Files, submissions, exam video with presigned URLs (NFR-6) | MinIO (S3 API) | Large objects in DB are a bad fit | GridFS, no presigned URLs |
| Operational complexity | Four systems | One | One + object store anyway |

**Decision:** polyglot persistence. The cost is four systems in Docker Compose, which is accepted because each is used for what it is designed for; the "database per service" rule in architecture.md keeps coupling low. Revised 30 Dec 2026: only analytics uses MongoDB in the open pull requests, and ClickHouse replaces it in the target. If the first real course shows that PostgreSQL answers every dashboard within its budget and no telemetry is collected, ClickHouse is dropped (ADR-009).

## D4. Synchronous service interaction

| Criterion | REST externally + gRPC internally | REST everywhere | Events only (no sync calls) |
|-----------|-----------------------------------|-----------------|-----------------------------|
| Immediate acknowledgements (submission receipt FR-9, attempt finalization FR-14) | Yes | Yes | No: receipts would be eventually consistent |
| Typed, versioned contracts between Go services | protobuf | OpenAPI, looser | Event schemas only |
| Browser and agent compatibility | REST/JSON via Nginx | Same | Same |
| Debuggability | gRPC needs tooling (grpcurl) | curl | Kafka UI |

**Decision:** REST/JSON at the gateway for the web client and the Windows agent; gRPC between core services where a synchronous answer is needed (authorization checks, reference reads). Revised 30 Dec 2026: the Protobuf contracts stay and are served with Connect, inside one process in `core` and over HTTP/2 between services (ADR-008). Everything that does not need an immediate answer goes through Kafka. This is the open question §6 of architecture.md, now resolved.

## D5. ML inference serving

| Criterion | Python services + Rust/ONNX Runtime for hot paths | Python FastAPI only | Triton / TorchServe |
|-----------|---------------------------------------------------|---------------------|---------------------|
| Signal latency ≤ 10 s (NFR-3) and per-answer scoring volume (`quiz.answered` is the highest-rate topic) | ONNX Runtime in Rust gives low-latency, low-memory scoring | Adequate for batch, slower per request | Low latency, GPU-oriented |
| Model lifecycle: scikit-learn / PyTorch → ONNX | Export path documented; team member has done it | No export needed | Needs model repository and Docker image per version |
| Resource cost on the one server of the first step | Low | Medium | High (designed for GPU clusters) |
| Development speed for experiments | Python for training and evaluation stays | Fastest | Slowest |

**Decision (revised 23 Oct 2026 after supervisor review):** all ML modules are served from Python (FastAPI, scikit-learn, datasketch) in the MVP. The Rust/ONNX service is moved to *could* and will be built only if a measurement on the staging server shows a Python service cannot meet the budget. The end of the one-server limit does not change this: a second runtime needs a measured reason, not free capacity. The trigger figures: p95 scoring latency of `quiz.answered` events above 2 s, or sustained CPU above 50 % of one vCPU at 20 events/s with the full stack running (measurement task LMS-34). MinHash/LSH is not an ONNX model and stays in Python in any case.

### D3a. Analytics module runtime: Node.js vs Python-only

| Criterion | Node.js/Express (chosen) | Python/FastAPI |
|-----------|--------------------------|----------------|
| Shares types and API conventions with the Next.js web client (same TypeScript models for dashboard payloads) | Yes | No, separate models |
| Kafka consumer and MongoDB aggregation pipelines | kafkajs + MongoDB aggregation; no pandas needed at runtime | confluent-kafka + pandas |
| Owner's productivity (analytics engineer) | Primary stack | Secondary |
| Number of runtimes in the component | One (Node.js); pandas is used only in offline notebooks, not in the service | One |

**Decision (revised):** the analytics service is Node.js only; aggregations run as MongoDB pipelines, and pandas is confined to offline analysis notebooks. This removes the two-runtime component noted in the review. Total runtimes in production: Go (core), Node.js (web client and analytics), Python (ML). Rust is dropped from the MVP (D5).

## D6. Web client

| Criterion | Next.js (TypeScript) | React SPA (Vite) | Vue / Nuxt |
|-----------|----------------------|------------------|------------|
| Dashboards with charts (Chart.js / Recharts), accessibility checks (NFR-14) | Mature ecosystem | Same ecosystem | Smaller chart ecosystem |
| SSR for first paint ≤ 2 s on dashboards (NFR-2) | Built in | Client-only | Nuxt provides SSR |
| Team experience | Used in EduLMS | — | — |
| Routing, auth integration with JWT | App Router + middleware | Manual | Nuxt middleware |

**Decision:** Next.js. The analytics engineer prototypes dashboards with Chart.js inside the same application.

## Decisions deferred to stage 2

- Schema registry for Kafka (Confluent Schema Registry vs JSON Schema files in the repository): decided on 30 Dec 2026 for JSON Schema in `docs/03_architecture/schemas/` with a check in CI (planned). A registry server only when that check is not enough for all consumers (ADR-008).
- Retention of exam recordings: 7 days proposed in the technical specification, to be approved by the university before the pilot.
