# ADR-002: Modular core

Read this when you create a service, move code between services, or call one module from another.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. Today the open pull requests hold separate small services: `auth`, `quizzes`, `grading` (#31), `courses` (#43), `event-collector` (#49), `notifications` (#54), `files` (#58), `assignments` (#59).

## Context

Most changes in the academic part cross several areas. An accepted excuse touches attendance, a deadline, a defence place and a notice. With one service per area, each such change needs several releases and network calls, while the same three people own all of them. Grades, exam load and untrusted files have the opposite need: a fault elsewhere must not reach them.

## Decision

One Go image `core` holds the academic modules (ADR-010). A part becomes its own service only for one of these reasons:

| Reason | Services |
|---|---|
| Different trust | `identity`, `gradebook`, `integrity-review`, `absence`, `notary`, `telegram`, `mcp-student`, `mcp-teacher` |
| Different load | `exam` |
| Different runtime | `web`, `public-site`, `analytics-api`, `anomaly-scorer`, `integrity-scorer` |
| Untrusted input | `files`, `event-collector`, `coderun`, `judge-node` |

Rules inside `core`:

- Each module has its own schema and its own database role. No query reads the schema of another module.
- Modules call each other through generated Connect interfaces, in the same process.
- The few operations that must be atomic across modules share one transaction through an explicit unit-of-work interface. Everything else goes through events, and the screen shows the pending state.
- Import rules in CI stop a module from importing the inside of another.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| One service per domain | Coordination cost without independent teams. A [HotOS 2023 paper](https://doi.org/10.1145/3593856.3595909) by Google authors argues that such services mix logical and physical borders (we read summaries, not the full text) |
| One program for everything | Grades, exam load and untrusted files would fail together |
| Edge-first on Cloudflare Workers and Durable Objects | No storage location in Kazakhstan (ADR-003) and dependence on one supplier |
| Keep the services of the open pull requests | They already ask `courses` over HTTP on each request, so one slow service slows the others |

## Consequences

- One place to read, one release for a change across the academic part.
- A bad release of `core` affects all its modules. `exam` must keep working while `core` is down.
- Role per module and unit of work pull against each other. The list of atomic operations has to stay short and written down.
- Moving a module out later needs more than new wiring, because calls in one process never time out or repeat. Contract tests therefore inject delays, errors and duplicates.
- Code from #43, #54 and #59 moves into modules after it has landed, see [migration.md](../migration.md).

## When to revisit

When a measurement shows that a module needs another trust level, scale, runtime or release rhythm, or when separate teams own the modules.

Related: [services](../services/README.md), [conventions.md](../../engineering/conventions.md).
