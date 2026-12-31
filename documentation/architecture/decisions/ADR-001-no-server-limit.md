# ADR-001: No server limit

Read this when you plan capacity, choose an infrastructure component, or need to explain why the target design differs from the approved documents.

Status: accepted on 28 December 2026. The owner proposed it and reported on the same day that the supervisor agrees, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. Main holds no service; its Compose file starts only databases, Kafka and object storage; open pull request #31 starts everything with Docker Compose.

## Context

Before 30 December 2026 the approved documents described a small installation:

| Document | What it said |
|---|---|
| `docs/01_proposal/proposal.md`, section 5 | "A deployable platform (Docker Compose)" |
| the same file, section 6, out of scope | "Multi-tenant SaaS operation, billing, Kubernetes deployment." |
| the same list | "Integration with university information systems (student registry, timetable) beyond CSV import." and "Mobile applications; macOS/Linux client agents." |
| `docs/03_architecture/architecture.md`, section 5 | "Production target: a single VPS (4 vCPU, 8 GB) with Docker Compose for the MVP; Kubernetes is out of scope." |
| `docs/09_project_management/project_management.md`, risk R10 | names "deepfake detection, mobile apps, lab-defense queue" as scope creep, work beyond the agreed scope |

On 23 October 2026 the supervisor questioned the size of the stack. The log `docs/10_supervisor_feedback.md` records point 3 as a summary: "Five runtimes and four stores plus Kafka and MinIO on one 4 vCPU / 8 GB VPS. Rust/ONNX not justified at 20 events/s; MinHash is not an ONNX model; analytics needs two runtimes. Which figure would show Python is not enough?" The team answered with a simpler stack: Rust left the MVP and analytics kept one runtime. Point 2 of the same review said that the lead owns too much.

On 28 December 2026 the owner removed the limit of one server.

## Decision

- Design for the best result in correctness, speed, security and clarity. The size of a server or a monthly price does not decide.
- Every component still needs a reason and an owner. "We have the resources" is no reason.
- A laptop runs the same images with Docker Compose. Kubernetes adds replicas, operators and policy; it adds no different code.
- The supervisor agrees with the wider scope, Kubernetes and the defence queue included. Task T-003 changed `docs/`. `project_management.md`, section 6, also asks for a YouTrack task approved in the weekly meeting; the lead creates it.
- Milestone M4 (31 January 2027) keeps its scope: one scenario on one staging server with Compose.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Keep one server and its fallbacks (MongoDB into PostgreSQL, Kafka to NATS) | One failure stops an exam, and untrusted code would run beside grades |
| Change `docs/` without a record | The supervisor approved the present text; the feedback log has to show his answer |
| Hide the target design until the defence | The supervisor would meet a different system from the one he approved |

## Consequences

- Three people operate more products. Load alone does not justify Kafka, ClickHouse or Kubernetes at about 10,000 students (estimate). Replay, isolation and safe failover do.
- If Kubernetes has to go later, the Compose setup, the module borders and the grade rules remain valid, and only ADR-017 loses its reason.
- The defence queue (ADR-016) was named as scope creep. It is now part of the agreed scope.
- The performance targets of the specification (100 users, 20 events per second) stay the condition for acceptance. Section 5.1 of the specification adds the values of the target design. All three members review that change.

## When to revisit

When no hosting place in Kazakhstan can give what ADR-017 needs.

Related: [migration.md](../migration.md), [overview.md](../overview.md), [platform.md](../../operations/platform.md).
