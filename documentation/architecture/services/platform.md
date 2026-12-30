# platform: shared Go kit

Read this when you write a Go service or change code that all services import.

| | |
|---|---|
| Status | in open pull request #31; additions in #69 (rate limits) and #50 (`courseaccess`); not on main |
| Owner | Aitbek |
| Code | `services/platform`, module `github.com/Newterios/Examory/services/platform` |
| Used by | every Go service through a `replace` line in its `go.mod`; there is no `go.work` |

It is a library. It has no process, port or database of its own.

## Packages

| Package | Purpose |
|---|---|
| `config` | reads environment variables, reports all errors at once, never prints a secret |
| `logging` | JSON logs with service name and request id, hides sensitive keys |
| `httpx` | Gin engine, middleware, strict JSON, problem responses (RFC 9457), paging, health routes, graceful stop |
| `authn` | access token claims, Ed25519 keys, signing and verification through JWKS |
| `ratelimit` | fixed-window limits in Redis, in-memory fallback; `Peek` is added in #69 |
| `events`, `eventschema` | envelope, topics, typed payloads; validation against the JSON Schemas |
| `db`, `migrate` | pgx pool with timeouts, transaction helper, embedded SQL migrations with checksums |
| `outbox` | writes an event in the caller's transaction, relay sends it to Kafka |
| `consumer` | Kafka consumer group that applies each `event_id` once |
| `kafkax`, `redisx` | client wrappers |
| `courseaccess` (#50) | asks `courses` whether a teacher or a group belongs to a course |
| `clock`, `ids`, `testpg` | testable time, UUIDv7, throwaway database for tests |

## Tables it adds to a service

| Table | Content |
|---|---|
| `outbox` | event id, topic, partition key, envelope, attempts, last error, time of publishing |
| `processed_events` | consumer name and event id, one row per applied event |

## Behaviour to rely on

| Part | Value in the code |
|---|---|
| Access token | EdDSA only, type `at+jwt`, issuer and audience checked, 30 s clock tolerance, lifetime up to 1 hour |
| Key cache | 5 minutes, then refreshed in the background; only an unknown key id waits (up to 5 s), at most one refresh per 30 s; while `auth` is down the old set is served until 1 hour after the last successful fetch |
| HTTP server | header timeout 5 s, read 15 s, write 30 s, idle 120 s, graceful stop 20 s |
| Database pool | statement and lock timeout 5 s, 10 connections by default; `InTx` waits up to 5 s for a connection and its code must not use the pool |
| Relay | 100 rows per tick, retry from 200 ms to 30 s, sent rows deleted after 72 hours, one active relay per database |
| Order | rows with the same partition key are sent strictly in order |
| Delivery | at least once; a repeat has identical bytes and the same `event_id` |
| Consumer | offset is committed after the handler's transaction; temporary errors are retried without a limit (100 ms to 30 s); data that PostgreSQL refuses is rejected after 10 refusals; the offset waits until the rejected record is stored |

## Known defects

- One consumer handles all its partitions in one loop: while one event waits for the database, all others wait too.
- 100 waiting rows of one failing key fill the relay batch and stop all other keys.
- `courseaccess` turns every failure into one error without a cause and writes no log; a missing address or token does not stop the service at start.
- There are no metrics and no traces.
- A module that pins an older `golang.org/x/net` stops compiling after #31 is merged, although git shows no conflict. Run `go mod tidy` in each module.

## In the target (planned)

- A failed event goes to a dead-letter topic of the consumer, with a tool that replays it.
- Tokens carry audience, client, `act` claim and scopes. A route refuses delegated tokens until it opts in, see [ADR-012](../decisions/ADR-012-delegated-access.md).
- `courseaccess` is replaced by OpenFGA checks, see [ADR-007](../decisions/ADR-007-authorization.md).
- River runs jobs inside a service, see [ADR-018](../decisions/ADR-018-jobs-and-long-processes.md).
- OpenTelemetry metrics and traces for requests, relay delay and consumer lag, see [observability.md](../../operations/observability.md).
- Internal calls use generated Connect clients, see [events-and-apis.md](../events-and-apis.md).

Changes here touch every service: additive changes only, or one pull request that updates all users. How to write tests: [testing.md](../../engineering/testing.md).
