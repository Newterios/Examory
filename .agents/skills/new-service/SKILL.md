---
name: new-service
description: Add a new service, worker, bot or MCP server to Examory, or split one out of an existing service, so that code, contracts, CI, documents, threat model and tasks stay in step. Use when a feature seems to need its own service or when a new folder under services/ or ml/ is created.
---

# Add a service

## 1. Does it need to exist?

Write three lines before any code: which data it owns, why it must scale, fail or be released separately from its neighbours, who owns it. If two of the three have no good answer, make it a module inside an existing service. Look at `documentation/architecture/services/README.md` for what is already there and at `documentation/architecture/decisions/` for what was decided.

## 2. Boundaries

- Its own database and its own database role. Nobody else reads its tables.
- Commands come through its API, facts leave as events through the outbox. Name the events now and follow the change-contract skill.
- Every endpoint has a row in an access table: role, condition, what a stranger gets.
- Internal calls carry a service identity. Calls that decide access fail closed; a running exam must not depend on them.
- Grades, attendance, attempts and risk signals: read `documentation/security/invariants.md` first.

## 3. Build it like its neighbours

Go: copy the structure of `services/quizzes` (`cmd`, `internal/domain`, `internal/app`, `internal/adapters`), use `services/platform`, follow `.claude/rules/go.md`. Python: follow `ml/service`. TypeScript: follow the newest module of the same kind.

Start with one thin path through all layers: a request, a rule, a row, an event, a test on real infrastructure. Then widen.

## 4. Wire it in

- [ ] `go.mod` with the same Go and dependency versions as the other modules; `govulncheck` clean
- [ ] Dockerfile: minimal image, normal user, read-only, health check
- [ ] Compose: own block with limits, health check, secrets from `.env`; database created in `deploy/postgres`
- [ ] Gateway: own route and own rate-limit zone, counted per account and token
- [ ] `Makefile` module list; CI finds Go modules by itself, other languages need a job
- [ ] JSON Schemas for its events, copied where a consumer embeds them
- [ ] Metrics, structured logs with request id, readiness that really checks dependencies
- [ ] `.env.example` with every variable

## 5. Tell the project

- [ ] `documentation/architecture/services/<name>.md` from the page of a similar service
- [ ] a row in `documentation/architecture/services/README.md`, the data flow in `overview.md` when it changed
- [ ] threats and controls in `documentation/security/threat-model.md`
- [ ] a decision record when a new store, broker, language or framework appears
- [ ] a rule file in `.claude/rules/` only if the service has rules of its own, plus a row in `AGENTS.md`
- [ ] follow-up cards in `tasks/`

`node scripts/ai/check.mjs` fails when a Go service has no page.
