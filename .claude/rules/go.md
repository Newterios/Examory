---
paths:
  - "services/**/*.go"
  - "services/**/go.mod"
  - "sim/**/*.go"
---

# Go services

- Layout: `cmd/<name>/main.go` wires, `internal/domain` holds rules without I/O, `internal/app` holds use cases and ports, `internal/adapters/{http,postgres,redis,...}` implement them. The domain imports nothing from the other two. `quizzes` is the reference service.
- Use `services/platform` for configuration, logging, HTTP, JWT, rate limits, events, outbox, consumers, migrations and ids. Do not write a second version. A change there needs all modules green and the owner's review.
- A state change and its event are written in one transaction through `outbox.Enqueue`. Never publish to Kafka from a handler.
- Consumers go through `platform/consumer`: one effect per `event_id`, the offset is committed after the transaction. A payload that can never succeed returns `ErrPermanent`.
- No call to another service while a database transaction or row lock is open.
- Every handler checks role, membership and ownership on the server. A resource of somebody else answers like one that does not exist.
- Errors go out as `application/problem+json` with a stable `code`; the internal text stays in the log. Logs carry ids, never answers, tokens, names or e-mail.
- Request bodies use the strict decoder, lists have a limit and a cursor, every outgoing call has a timeout and a context.
- Time comes from `clock.Clock`, ids from `ids.NewV7`. Deadlines are decided by the server clock.
- Tests: table tests for the domain, fakes from `apptest` for use cases, `//go:build integration` against real PostgreSQL, Kafka and Redis for adapters. Access rules get negative tests. Run with `-race`.
- Expert help when needed: `.agents/library/backend/golang-concurrency`, `golang-testing`, `api-and-interface-design`, `.agents/library/devops/otel-go`.
