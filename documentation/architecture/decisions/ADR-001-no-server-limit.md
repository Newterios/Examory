# ADR-001: No server limit

Read this when you plan capacity, choose an infrastructure component, or need to explain why the target design differs from the approved documents.

Status: proposed by the owner on 28 December 2026. Confirmed by the supervisor: no.
Implementation: planned. Main holds no service and no deployment files; open pull request #31 starts everything with Docker Compose.

## Context

The approved documents describe a small installation:

| Document on main | What it says |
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
- `docs/` stays as approved until the supervisor has answered. The first task of the lead is a note to him with this record. `project_management.md`, section 6, also asks for a YouTrack task approved in the weekly meeting; the lead creates it.
- Milestone M4 (31 January 2027) keeps its scope: one scenario on one staging server with Compose.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Keep one server and its fallbacks (MongoDB into PostgreSQL, Kafka to NATS) | One failure stops an exam, and untrusted code would run beside grades |
| Change `docs/` now | The supervisor approved the present text; he must see the change first |
| Hide the target design until the defence | The supervisor would meet a different system from the one he approved |

## Consequences

- Three people operate more products. Load alone does not justify Kafka, ClickHouse or Kubernetes at about 10,000 students (estimate). Replay, isolation and safe failover do.
- The supervisor may refuse. Then the Compose setup, the module borders and the grade rules remain valid, and only ADR-017 loses its reason.
- The defence queue (ADR-016) was named as scope creep and needs the same confirmation.
- The performance targets of the specification (100 users, 20 events per second) need new values, reviewed by all three members.

## When to revisit

After the answer of the supervisor, or when no hosting place in Kazakhstan can give what ADR-017 needs.

Related: [migration.md](../migration.md), [overview.md](../overview.md), [platform.md](../../operations/platform.md).
