---
paths:
  - "**/migrations/*.sql"
  - "**/*.sql"
---

# Database

- A migration that has been applied is never edited: the migrator compares checksums and refuses to start. Add the next number.
- A migration must work while the old version of the service still runs: add first, backfill in batches, switch the code, drop in a later release. Large tables get `CREATE INDEX CONCURRENTLY` in a migration of its own.
- Invariants live in the schema where they can: `NOT NULL`, `CHECK`, unique keys, foreign keys inside one service, exclusion constraints for overlapping times.
- No service reads or joins tables of another service.
- Ids are UUIDv7. Times are `timestamptz` in UTC. Money and points are `numeric` or integers, never floats.
- Ledger tables (grades, attendance, audit, reviews) are append-only: the service role has no `UPDATE` or `DELETE` on them.
- Every query on a growing table has an index that fits its filter and order. Check with `EXPLAIN (ANALYZE, BUFFERS)` on realistic volume before calling it fast.
- Expert help when needed: `.agents/library/backend/postgres-best-practices`, for backup and recovery `.agents/library/devops/setting-up-postgres-disaster-recovery`.
