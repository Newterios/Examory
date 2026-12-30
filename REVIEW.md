# Review instructions

Report only defects that change behaviour, security or data. No style remarks: gofmt, ruff, ESLint and the type checker cover that.

Look first at:

- access: role, course and group membership, ownership, also for lists, exports, caches and error texts;
- grades, attendance, excuses, attempts and risk signals: `documentation/security/invariants.md`;
- events: outbox in the same transaction, one effect per `event_id`, additive schema changes, all consumers updated;
- calls to other services inside an open transaction, missing timeouts, unbounded lists or uploads;
- time and deadlines taken from the client;
- tests that would pass without the change;
- numbers in documents without a source.

Ignore `.agents/library/` (third-party, pinned by hash), generated files, lock files and the frozen folders named in `AGENTS.md`.
