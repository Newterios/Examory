# ADR-008: Events and APIs

Read this when you add an event, a topic, a public route or a call between services.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: envelope and outbox are in open pull request #31, with JSON Schemas there and in later pull requests. OpenAPI files, Connect and a schema registry are planned.

## Context

`docs/03_architecture/events.md` is the first document in the order of truth. The approved decisions D2 and D4 chose Kafka, REST at the gateway and gRPC inside. The open pull requests use REST for internal calls. `architecture.md` keeps the schema registry open "when a third producer appears"; the open pull requests already contain more than three.

## Decision

| Path | Choice |
|---|---|
| Facts between services | Apache Kafka, the present JSON envelope, JSON Schema for each event type |
| Publishing | transactional outbox: state and event in one PostgreSQL transaction |
| Outside API for web, CLI, MCP and bot | REST with JSON under `/v1`, one OpenAPI 3.1 file per service, problems by RFC 9457, `If-Match`, `Idempotency-Key` |
| Calls inside | Protobuf with Connect, in one process inside `core` and over HTTP/2 between services |

- No user request waits for Kafka.
- CI rejects an incompatible change of a schema, an OpenAPI file or a Protobuf file.
- Each topic has a list of allowed producers. The broker checks the identity of the service, because the field `producer` in a message proves nothing.
- Signals and grades use separate topics. This is a contract change: in open pull requests #31 and #56 `risk.reviewed` and `grade.assigned` share `lms.grades`.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| NATS JetStream | Lighter and sound. The consumers and the replay tool already use Kafka |
| Redpanda | Business Source License, which is no open-source licence |
| Protobuf for events | A rewrite of Go, Python and Node.js code without gain at this volume, about 600 events per second at an exam peak (estimate) |
| Debezium in place of the outbox relay | A stopped replication slot can fill the disk of the database |
| REST inside with a shared static token | The called service cannot tell who calls |
| GraphQL or public gRPC | More surface for access checks; poor fit for simple scripts |

## Consequences

- Kafka is kept for replay, order per key and long retention. The volume alone would not need it.
- Delivery is at least once, so every consumer removes duplicates by `event_id`.
- Two contract languages exist: OpenAPI outside and Protobuf inside. The mapping is code that needs tests.
- Contract changes need the review of all three members.
- `lms.users` is kept 30 days and `lms.courses` 90 days. A new consumer needs a snapshot from the owner to build its copy.

## When to revisit

- Debezium: when the publish delay stays above 1 second at p99 after sharding the relay, or a producer cannot be changed.
- A registry server (Apicurio): when the check in CI is no longer enough for all consumers.

Related: [events-and-apis.md](../events-and-apis.md), [conventions.md](../../engineering/conventions.md).
