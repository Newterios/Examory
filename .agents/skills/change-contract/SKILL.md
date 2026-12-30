---
name: change-contract
description: Change something several parts of Examory rely on - a Kafka event, a JSON Schema, a shared HTTP or RPC endpoint, a role or scope, a database field read by another service. Use before editing docs/03_architecture/events.md, docs/03_architecture/schemas, services/platform or any API another service or client calls.
---

# Change a contract

Order of truth when documents disagree: `docs/03_architecture/events.md`, then `technical_specification.md`, then `architecture.md`, then `proposal.md`.

1. **List who is affected.** Producers, consumers, web client, analytics, ML, MCP, bot, tests, embedded schema copies (`make sync-schemas`). Search for the event type and the field name; do not rely on memory.
2. **Prefer an addition.** A new optional field keeps the version. Renaming, removing, changing a type or a meaning needs a new version of the payload, and both versions are published until every consumer has moved.
3. **Order of rollout.** Consumers that accept both, then the producer, then removal of the old form in a later task. A single release never requires two services to switch at the same moment.
4. **Schema first.** Edit `docs/03_architecture/schemas/<type>.v<N>.schema.json`, then the text in `events.md` with a changelog line marked "proposal, pending review", then code. Keep identifiers, no personal data and no free text of students in an event.
5. **Tests.** The producer validates the serialized event against the schema. Every consumer has a test with the old and the new form, a duplicate `event_id`, and an unknown field.
6. **Partition key and order.** Student actions: `actor.user_id`. Course facts: `context.course_id`. If order matters across keys, the design is wrong; say so.
7. **Grades, attendance and risk signals** have extra rules in `documentation/security/invariants.md`.

Changes to the event contract need the review of all three team members before merge. Put the list of affected parts into the pull request text.
